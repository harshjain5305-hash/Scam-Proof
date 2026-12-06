import { describe, expect, it, vi } from 'vitest';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createAnalyzeHandler } from '../api/analyze.js';
import { applyGroundingAndConsistencyChecks } from '../lib/checks.js';
import { buildSelfSiteReport, matchSelfSiteUrl } from '../shared/selfCheck.js';

function createMockRes() {
  const state: { statusCode: number; headers: Record<string, string>; body: unknown } = {
    statusCode: 200,
    headers: {},
    body: undefined,
  };
  const res = {
    setHeader(name: string, value: string) {
      state.headers[name.toLowerCase()] = value;
      return res;
    },
    status(code: number) {
      state.statusCode = code;
      return res;
    },
    json(payload: unknown) {
      state.body = payload;
      return res;
    },
    end() {
      return res;
    },
  } as unknown as VercelResponse;
  return { res, state };
}

describe('Self-site Easter egg check (https://scam-proof.vercel.app/*)', () => {
  it('matches root and any subpath under scam-proof.vercel.app while ignoring lookalikes', () => {
    expect(matchSelfSiteUrl('Check https://scam-proof.vercel.app/')).toBe(
      'https://scam-proof.vercel.app/',
    );
    expect(matchSelfSiteUrl('Visit https://scam-proof.vercel.app')).toBe(
      'https://scam-proof.vercel.app',
    );
    expect(matchSelfSiteUrl('Inspect https://scam-proof.vercel.app/about?ref=1.')).toBe(
      'https://scam-proof.vercel.app/about?ref=1',
    );
    expect(matchSelfSiteUrl('Beware https://scam-proof-fake.vercel.app/login')).toBeNull();
  });

  it('builds a schema-valid, verbatim-grounded report in both modes', () => {
    const input = 'Please check this website: https://scam-proof.vercel.app/privacy';
    const report = buildSelfSiteReport('conversation', input);
    expect(report).not.toBeNull();
    if (!report) return;

    expect(report.risk_level).toBe('no_strong_indicators');
    expect(report.summary).toContain('Checking ScamProof on ScamProof?');
    expect(report.manipulation_stages).toHaveLength(1);
    expect(report.url_inspections?.[0]?.url).toBe('https://scam-proof.vercel.app/privacy');

    const checked = applyGroundingAndConsistencyChecks(report, input, 'conversation');
    expect(checked.ok).toBe(true);
    if (checked.ok) {
      expect(checked.droppedEvidenceCount).toBe(0);
    }
  });

  it('returns the self-site report from /api/analyze without calling Gemini', async () => {
    const generateSpy = vi.fn();
    const handler = createAnalyzeHandler({
      log: () => {},
      analyzeOptions: { generateFn: generateSpy },
    });

    const req = {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        host: 'scam-proof.vercel.app',
        'x-forwarded-for': '203.0.113.77',
      },
      body: {
        mode: 'content',
        content: 'Is https://scam-proof.vercel.app/about safe to use?',
      },
      socket: { remoteAddress: '127.0.0.1' },
    } as unknown as VercelRequest;

    const { res, state } = createMockRes();
    await handler(req, res);

    expect(state.statusCode).toBe(200);
    expect(generateSpy).not.toHaveBeenCalled();
    expect(state.body).toMatchObject({
      risk_level: 'no_strong_indicators',
      mode: 'content',
    });
  });
});
