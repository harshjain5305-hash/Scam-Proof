import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  AnalyzeRequestSchema,
  MAX_BODY_BYTES,
  type ApiErrorCode,
  type InvestigationMode,
  type UrlInspectionResult,
} from '../shared/schema.js';
import {
  extractClientIp,
  hasUnsafePrototypeKeys,
  InMemoryDuplicateGuard,
  InMemoryRateLimiter,
} from '../lib/checks.js';
import { analyzeWithGemini, type AnalyzeOptions } from '../lib/gemini.js';
import { inspectUrlsFromText } from '../lib/urlInspector.js';
import { buildSelfSiteReport } from '../shared/selfCheck.js';

export const GEMINI_FREE_TIER_RPM = 15;
export const PER_IP_HOURLY_LIMIT = 60;
export const GLOBAL_HOURLY_LIMIT = 150;

const defaultIpRateLimiter = new InMemoryRateLimiter({
  windowMs: 60_000,
  maxRequests: GEMINI_FREE_TIER_RPM,
  minIntervalMs: 3_000,
});

const defaultIpHourlyLimiter = new InMemoryRateLimiter({
  windowMs: 3_600_000,
  maxRequests: PER_IP_HOURLY_LIMIT,
});

const defaultGlobalRateLimiter = new InMemoryRateLimiter({
  windowMs: 60_000,
  maxRequests: GEMINI_FREE_TIER_RPM,
});

const defaultGlobalHourlyLimiter = new InMemoryRateLimiter({
  windowMs: 3_600_000,
  maxRequests: GLOBAL_HOURLY_LIMIT,
});

const defaultDuplicateGuard = new InMemoryDuplicateGuard(60_000, 3);

export interface HandlerDependencies {
  rateLimiter?: InMemoryRateLimiter;
  hourlyRateLimiter?: InMemoryRateLimiter;
  globalRateLimiter?: InMemoryRateLimiter;
  globalHourlyLimiter?: InMemoryRateLimiter;
  duplicateGuard?: InMemoryDuplicateGuard;
  analyzeOptions?: AnalyzeOptions;
  inspectUrlsFn?: (text: string) => Promise<UrlInspectionResult[]>;
  log?: (entry: Record<string, unknown>) => void;
}

export const PRODUCTION_ORIGIN = 'https://scam-proof.vercel.app';

function isAllowedOrigin(origin: string, hostHeader?: string): boolean {
  const normalized = origin.trim().toLowerCase();
  if (normalized === PRODUCTION_ORIGIN) return true;
  if (/^https:\/\/scam-proof(-[a-z0-9-]+)?\.vercel\.app$/i.test(normalized)) return true;
  if (normalized.startsWith('chrome-extension://')) return true;
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(normalized)) return true;

  if (hostHeader) {
    const normalizedHost = hostHeader.trim().toLowerCase();
    try {
      const parsed = new URL(origin);
      if (
        (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
        parsed.host.toLowerCase() === normalizedHost
      ) {
        return true;
      }
    } catch {
      return false;
    }
  }

  const extraOrigin = process.env.ALLOWED_EXTENSION_ORIGIN?.trim();
  if (extraOrigin && origin === extraOrigin) return true;
  return false;
}

function applyCorsHeaders(req: VercelRequest, res: VercelResponse): boolean {
  const originHeader = req.headers.origin;
  const origin = typeof originHeader === 'string' ? originHeader.trim() : '';
  if (!origin) return true;

  const hostHeader = typeof req.headers.host === 'string' ? req.headers.host : undefined;
  if (!isAllowedOrigin(origin, hostHeader)) {
    return false;
  }

  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader(
    'Access-Control-Expose-Headers',
    'Retry-After, X-RateLimit-Limit, X-RateLimit-Remaining',
  );
  return true;
}

function sendError(
  res: VercelResponse,
  status: number,
  error: ApiErrorCode,
  message: string,
): void {
  res.status(status).json({ error, message });
}

function getBodyByteLength(req: VercelRequest): number {
  const contentLength = req.headers['content-length'];
  if (typeof contentLength === 'string') {
    const parsed = Number.parseInt(contentLength, 10);
    if (Number.isFinite(parsed) && parsed >= 0) {
      return parsed;
    }
  }
  if (typeof req.body === 'string') {
    return Buffer.byteLength(req.body, 'utf8');
  }
  if (Buffer.isBuffer(req.body)) {
    return req.body.byteLength;
  }
  if (req.body && typeof req.body === 'object') {
    try {
      return Buffer.byteLength(JSON.stringify(req.body), 'utf8');
    } catch {
      return MAX_BODY_BYTES + 1;
    }
  }
  return 0;
}

export function createAnalyzeHandler(deps: HandlerDependencies = {}) {
  const rateLimiter = deps.rateLimiter ?? defaultIpRateLimiter;
  const hourlyRateLimiter = deps.hourlyRateLimiter ?? defaultIpHourlyLimiter;
  const globalRateLimiter = deps.globalRateLimiter ?? defaultGlobalRateLimiter;
  const globalHourlyLimiter = deps.globalHourlyLimiter ?? defaultGlobalHourlyLimiter;
  const duplicateGuard = deps.duplicateGuard ?? defaultDuplicateGuard;
  const inspectUrlsFn = deps.inspectUrlsFn ?? inspectUrlsFromText;
  const log =
    deps.log ??
    ((entry: Record<string, unknown>) => {
      console.info(JSON.stringify(entry));
    });

  return async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
    const startedAt = Date.now();
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const originAllowed = applyCorsHeaders(req, res);

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }

    let loggedMode: InvestigationMode | 'unknown' = 'unknown';
    let loggedLength = 0;

    const finishLog = (status: number, errorCode?: ApiErrorCode, extra?: Record<string, unknown>) => {
      // Privacy rule: log metadata only; NEVER log submitted content, prompt, or model output.
      log({
        event: 'analyze',
        mode: loggedMode,
        inputLength: loggedLength,
        latencyMs: Date.now() - startedAt,
        status,
        ...(errorCode ? { error: errorCode } : {}),
        ...extra,
      });
    };

    if (!originAllowed) {
      finishLog(403, 'forbidden_origin');
      sendError(res, 403, 'forbidden_origin', 'Requests from this origin are not allowed.');
      return;
    }

    if (req.method !== 'POST') {
      finishLog(405, 'method_not_allowed');
      sendError(res, 405, 'method_not_allowed', 'Method not allowed. Use POST.');
      return;
    }

    const contentTypeHeader = req.headers['content-type'];
    if (typeof contentTypeHeader === 'string' && !contentTypeHeader.toLowerCase().includes('application/json')) {
      finishLog(415, 'unsupported_media_type');
      sendError(
        res,
        415,
        'unsupported_media_type',
        'Unsupported Content-Type. Use application/json.',
      );
      return;
    }

    if (getBodyByteLength(req) > MAX_BODY_BYTES) {
      finishLog(413, 'payload_too_large');
      sendError(
        res,
        413,
        'payload_too_large',
        `Request payload exceeds the ${Math.floor(MAX_BODY_BYTES / 1024)} KB limit.`,
      );
      return;
    }

    let rawPayload: unknown = req.body;
    if (typeof rawPayload === 'string') {
      if (rawPayload.includes('"__proto__"') || rawPayload.includes('"constructor"')) {
        finishLog(400, 'invalid_input');
        sendError(res, 400, 'invalid_input', 'Request contains disallowed property keys.');
        return;
      }
      try {
        rawPayload = JSON.parse(rawPayload);
      } catch {
        finishLog(400, 'invalid_input');
        sendError(res, 400, 'invalid_input', 'Request body must be valid JSON.');
        return;
      }
    }

    if (!rawPayload || typeof rawPayload !== 'object' || Array.isArray(rawPayload)) {
      finishLog(400, 'invalid_input');
      sendError(res, 400, 'invalid_input', 'Request body must be a JSON object.');
      return;
    }

    if (hasUnsafePrototypeKeys(rawPayload as Record<string, unknown>)) {
      finishLog(400, 'invalid_input');
      sendError(res, 400, 'invalid_input', 'Request contains disallowed property keys.');
      return;
    }

    const parsedRequest = AnalyzeRequestSchema.safeParse(rawPayload);
    if (!parsedRequest.success) {
      const candidate = rawPayload as Record<string, unknown>;
      if (candidate.mode === 'content' || candidate.mode === 'conversation') {
        loggedMode = candidate.mode;
      }
      if (typeof candidate.content === 'string') {
        loggedLength = candidate.content.length;
      }

      const firstIssue = parsedRequest.error.issues[0];
      finishLog(400, 'invalid_input');
      sendError(
        res,
        400,
        'invalid_input',
        firstIssue?.message ?? 'Invalid investigation request.',
      );
      return;
    }

    const { mode, content } = parsedRequest.data;
    loggedMode = mode;
    loggedLength = content.length;

    const clientIp = extractClientIp(
      req.headers as Record<string, string | string[] | undefined>,
      req.socket?.remoteAddress,
    );
    const ipCheck = rateLimiter.check(clientIp);
    res.setHeader('X-RateLimit-Limit', String(ipCheck.limit));
    res.setHeader('X-RateLimit-Remaining', String(ipCheck.remaining));

    if (!ipCheck.allowed) {
      res.setHeader('Retry-After', String(ipCheck.retryAfterSeconds));
      finishLog(429, 'rate_limited', { reason: ipCheck.reason });
      const message =
        ipCheck.reason === 'burst_throttle'
          ? `Please wait ${ipCheck.retryAfterSeconds}s between analyses to avoid rapid requests.`
          : `Rate limit reached (${ipCheck.limit} analyses per minute). Please wait ${ipCheck.retryAfterSeconds}s and try again.`;
      sendError(res, 429, 'rate_limited', message);
      return;
    }

    const globalCheck = globalRateLimiter.check('global');
    if (!globalCheck.allowed) {
      res.setHeader('X-RateLimit-Remaining', '0');
      res.setHeader('Retry-After', String(globalCheck.retryAfterSeconds));
      finishLog(429, 'rate_limited', { reason: 'global_rpm_cap' });
      sendError(
        res,
        429,
        'rate_limited',
        `AI service is at capacity (${GEMINI_FREE_TIER_RPM} requests/min limit). Please wait ${globalCheck.retryAfterSeconds}s and try again.`,
      );
      return;
    }

    const ipHourlyCheck = hourlyRateLimiter.check(clientIp);
    if (!ipHourlyCheck.allowed) {
      res.setHeader('X-RateLimit-Remaining', '0');
      res.setHeader('Retry-After', String(ipHourlyCheck.retryAfterSeconds));
      finishLog(429, 'rate_limited', { reason: 'ip_hourly_cap' });
      sendError(
        res,
        429,
        'rate_limited',
        `Hourly limit reached (${PER_IP_HOURLY_LIMIT} analyses/hour). Please try again later.`,
      );
      return;
    }

    const globalHourlyCheck = globalHourlyLimiter.check('global');
    if (!globalHourlyCheck.allowed) {
      res.setHeader('X-RateLimit-Remaining', '0');
      res.setHeader('Retry-After', String(globalHourlyCheck.retryAfterSeconds));
      finishLog(429, 'rate_limited', { reason: 'global_hourly_cap' });
      sendError(
        res,
        429,
        'rate_limited',
        'Service hourly quota reached. Please try again later.',
      );
      return;
    }

    if (!duplicateGuard.check(clientIp, mode, content)) {
      res.setHeader('Retry-After', '30');
      finishLog(429, 'rate_limited', { reason: 'duplicate_flood' });
      sendError(
        res,
        429,
        'rate_limited',
        'Repeated identical submission detected. Please wait 30s before re-submitting the same text.',
      );
      return;
    }

    const selfSiteReport = buildSelfSiteReport(mode, content);
    if (selfSiteReport) {
      finishLog(200, undefined, { selfSiteCheck: true });
      res.status(200).json(selfSiteReport);
      return;
    }

    const [outcome, urlInspections] = await Promise.all([
      analyzeWithGemini(mode, content, deps.analyzeOptions),
      inspectUrlsFn(content).catch(() => [] as UrlInspectionResult[]),
    ]);
    if (!outcome.ok) {
      if (outcome.error === 'rate_limited') {
        res.setHeader('Retry-After', '20');
      }
      finishLog(outcome.status, outcome.error);
      sendError(res, outcome.status, outcome.error, outcome.message);
      return;
    }

    const finalReport =
      urlInspections.length > 0
        ? { ...outcome.report, url_inspections: urlInspections }
        : outcome.report;

    finishLog(200, undefined, {
      droppedEvidenceCount: outcome.droppedEvidenceCount,
      inspectedUrlsCount: urlInspections.length,
    });
    res.status(200).json(finalReport);
  };
}

export default createAnalyzeHandler();
