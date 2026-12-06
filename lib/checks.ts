import crypto from 'node:crypto';
import {
  sanitizeTextInput,
  type EvidenceItem,
  type InvestigationMode,
  type InvestigationReport,
  type ModelReport,
} from '../shared/schema.js';

export function normalizeForGrounding(text: string): string {
  return text.normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();
}

export function isQuoteInInput(quotedText: string, submittedInput: string): boolean {
  const normalizedQuote = normalizeForGrounding(quotedText);
  if (normalizedQuote.length === 0) {
    return false;
  }
  const normalizedInput = normalizeForGrounding(submittedInput);
  return normalizedInput.includes(normalizedQuote);
}

export type GroundingAndConsistencyResult =
  | {
      ok: true;
      report: InvestigationReport;
      droppedEvidenceCount: number;
    }
  | {
      ok: false;
      reason: 'too_many_ungrounded_quotes' | 'missing_evidence_for_risk' | 'contradictory_low_risk';
      message: string;
    };

export function applyGroundingAndConsistencyChecks(
  modelReport: ModelReport,
  submittedInput: string,
  mode: InvestigationMode,
): GroundingAndConsistencyResult {
  const originalEvidence = modelReport.evidence;
  const groundedEvidence: EvidenceItem[] = originalEvidence.filter((item) =>
    isQuoteInInput(item.quoted_text, submittedInput),
  );
  const droppedCount = originalEvidence.length - groundedEvidence.length;

  // Fail if more than half of the returned evidence items are not grounded in input.
  if (originalEvidence.length > 0 && droppedCount > originalEvidence.length / 2) {
    return {
      ok: false,
      reason: 'too_many_ungrounded_quotes',
      message: 'Model output failed evidence grounding verification.',
    };
  }

  // Consistency check: high or suspicious risk requires at least one grounded evidence item.
  if (
    (modelReport.risk_level === 'high' || modelReport.risk_level === 'suspicious') &&
    groundedEvidence.length === 0
  ) {
    return {
      ok: false,
      reason: 'missing_evidence_for_risk',
      message: 'Model output flagged elevated risk without verifiable evidence.',
    };
  }

  // Consistency check: no_strong_indicators cannot coexist with multiple high-confidence findings.
  const highConfidenceCount = groundedEvidence.filter(
    (item) => item.confidence === 'high',
  ).length;
  if (modelReport.risk_level === 'no_strong_indicators' && highConfidenceCount >= 2) {
    return {
      ok: false,
      reason: 'contradictory_low_risk',
      message: 'Model output contradicted itself between risk level and high-confidence findings.',
    };
  }

  const report: InvestigationReport = {
    ...modelReport,
    summary: sanitizeTextInput(modelReport.summary),
    mode,
    scam_categories:
      modelReport.risk_level === 'high' || modelReport.risk_level === 'suspicious'
        ? modelReport.scam_categories
        : [],
    evidence: groundedEvidence.map((item) => ({
      ...item,
      observation: sanitizeTextInput(item.observation),
      quoted_text: sanitizeTextInput(item.quoted_text),
      interpretation: sanitizeTextInput(item.interpretation),
    })),
    manipulation_stages:
      mode === 'conversation'
        ? modelReport.manipulation_stages.map((st) => ({
            stage: sanitizeTextInput(st.stage),
            explanation: sanitizeTextInput(st.explanation),
          }))
        : [],
    unknowns: modelReport.unknowns.map(sanitizeTextInput),
    recommended_actions: modelReport.recommended_actions.map(sanitizeTextInput),
  };

  return {
    ok: true,
    report,
    droppedEvidenceCount: droppedCount,
  };
}

export interface RateLimitConfig {
  windowMs: number;
  maxRequests: number;
  minIntervalMs?: number;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
  reason?: 'burst_throttle' | 'window_limit';
}

const DEFAULT_RATE_LIMIT: RateLimitConfig = {
  windowMs: 60_000,
  maxRequests: 15,
  minIntervalMs: 0,
};

const MAX_TRACKED_KEYS = 5000;

export class InMemoryRateLimiter {
  private readonly hits = new Map<string, number[]>();
  private readonly config: RateLimitConfig;

  constructor(config: RateLimitConfig = DEFAULT_RATE_LIMIT) {
    this.config = config;
  }

  check(key: string, now: number = Date.now()): RateLimitResult {
    const windowStart = now - this.config.windowMs;
    const existing = this.hits.get(key) ?? [];
    const recent = existing.filter((ts) => ts > windowStart);

    // Optional burst throttle: enforce minimum spacing between consecutive requests.
    const minIntervalMs = this.config.minIntervalMs ?? 0;
    if (minIntervalMs > 0 && recent.length > 0) {
      const lastHit = recent[recent.length - 1];
      const elapsed = now - lastHit;
      if (elapsed < minIntervalMs) {
        const retryAfterMs = minIntervalMs - elapsed;
        this.hits.set(key, recent);
        return {
          allowed: false,
          limit: this.config.maxRequests,
          remaining: Math.max(0, this.config.maxRequests - recent.length),
          retryAfterSeconds: Math.max(1, Math.ceil(retryAfterMs / 1000)),
          reason: 'burst_throttle',
        };
      }
    }

    if (recent.length >= this.config.maxRequests) {
      const oldestInWindow = recent[0];
      const retryAfterMs = Math.max(1000, oldestInWindow + this.config.windowMs - now);
      this.hits.set(key, recent);
      return {
        allowed: false,
        limit: this.config.maxRequests,
        remaining: 0,
        retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
        reason: 'window_limit',
      };
    }

    recent.push(now);
    this.hits.set(key, recent);

    if (this.hits.size > MAX_TRACKED_KEYS) {
      this.prune(windowStart);
    }

    return {
      allowed: true,
      limit: this.config.maxRequests,
      remaining: Math.max(0, this.config.maxRequests - recent.length),
      retryAfterSeconds: 0,
    };
  }

  private prune(windowStart: number): void {
    for (const [k, timestamps] of this.hits.entries()) {
      const active = timestamps.filter((ts) => ts > windowStart);
      if (active.length === 0) {
        this.hits.delete(k);
      } else {
        this.hits.set(k, active);
      }
    }
  }
}

export function hasUnsafePrototypeKeys(obj: Record<string, unknown>): boolean {
  const keys = Object.keys(obj);
  for (const key of keys) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      return true;
    }
  }
  return false;
}

export class InMemoryDuplicateGuard {
  private readonly entries = new Map<string, number[]>();
  private readonly windowMs: number;
  private readonly maxDuplicates: number;

  constructor(windowMs: number = 60_000, maxDuplicates: number = 3) {
    this.windowMs = windowMs;
    this.maxDuplicates = maxDuplicates;
  }

  check(ip: string, mode: string, content: string, now: number = Date.now()): boolean {
    const hash = crypto
      .createHash('sha256')
      .update(`${mode}:${content}`)
      .digest('hex');
    const key = `${ip}:${hash}`;
    const windowStart = now - this.windowMs;
    const recent = (this.entries.get(key) ?? []).filter((ts) => ts > windowStart);

    if (recent.length >= this.maxDuplicates) {
      this.entries.set(key, recent);
      return false;
    }

    recent.push(now);
    this.entries.set(key, recent);

    if (this.entries.size > MAX_TRACKED_KEYS) {
      for (const [k, timestamps] of this.entries.entries()) {
        const active = timestamps.filter((ts) => ts > windowStart);
        if (active.length === 0) this.entries.delete(k);
        else this.entries.set(k, active);
      }
    }

    return true;
  }
}

export function extractClientIp(
  headers: Record<string, string | string[] | undefined>,
  remoteAddress?: string,
): string {
  const xff = headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim().length > 0) {
    const first = xff.split(',')[0]?.trim();
    if (first) return first;
  } else if (Array.isArray(xff) && xff.length > 0) {
    const first = xff[0]?.split(',')[0]?.trim();
    if (first) return first;
  }
  return remoteAddress?.trim() || 'unknown';
}
