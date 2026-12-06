import { describe, expect, it } from 'vitest';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import healthHandler from '../api/health.js';
import { createAnalyzeHandler } from '../api/analyze.js';
import { InMemoryRateLimiter } from '../lib/checks.js';

interface MockResState {
  statusCode: number;
  headers: Record<string, string>;
  body: unknown;
}

function createMockRes(): { res: VercelResponse; state: MockResState } {
  const state: MockResState = {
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

function createMockReq(overrides: Partial<VercelRequest> = {}): VercelRequest {
  return {
    method: 'POST',
    headers: { 'x-forwarded-for': '198.51.100.42' },
    body: undefined,
    socket: { remoteAddress: '127.0.0.1' },
    ...overrides,
  } as unknown as VercelRequest;
}

describe('GET /api/health', () => {
  it('returns 200 ok:true with no-store header', () => {
    const { res, state } = createMockRes();
    healthHandler(createMockReq({ method: 'GET' }), res);
    expect(state.statusCode).toBe(200);
    expect(state.headers['cache-control']).toBe('no-store');
    expect(state.body).toEqual({ ok: true });
  });

  it('rejects non-GET methods with 405', () => {
    const { res, state } = createMockRes();
    healthHandler(createMockReq({ method: 'POST' }), res);
    expect(state.statusCode).toBe(405);
  });
});

describe('POST /api/analyze', () => {
  it('rejects non-POST methods with 405', async () => {
    const handler = createAnalyzeHandler({ log: () => {} });
    const { res, state } = createMockRes();
    await handler(createMockReq({ method: 'GET' }), res);
    expect(state.statusCode).toBe(405);
    expect(state.headers['cache-control']).toBe('no-store');
    expect(state.body).toMatchObject({ error: 'method_not_allowed' });
  });

  it('rejects oversized body with 413', async () => {
    const handler = createAnalyzeHandler({ log: () => {} });
    const { res, state } = createMockRes();
    await handler(
      createMockReq({
        headers: { 'content-length': String(30 * 1024) },
        body: { mode: 'content', content: 'x'.repeat(30 * 1024) },
      }),
      res,
    );
    expect(state.statusCode).toBe(413);
    expect(state.body).toMatchObject({ error: 'payload_too_large' });
  });

  it('rejects empty/short inputs with 400 invalid_input', async () => {
    const handler = createAnalyzeHandler({ log: () => {} });
    const { res, state } = createMockRes();
    await handler(createMockReq({ body: { mode: 'content', content: 'too short' } }), res);
    expect(state.statusCode).toBe(400);
    expect(state.body).toMatchObject({ error: 'invalid_input' });
  });

  it('enforces rate limiting with 429 and Retry-After', async () => {
    const handler = createAnalyzeHandler({
      rateLimiter: new InMemoryRateLimiter({ windowMs: 60_000, maxRequests: 1 }),
      log: () => {},
      analyzeOptions: {
        generateFn: async () => ({
          text: JSON.stringify({
            risk_level: 'no_strong_indicators',
            summary: 'Looks like a standard recipe.',
            evidence: [],
            manipulation_stages: [],
            unknowns: ['Sender identity not needed for plain recipe text.'],
            recommended_actions: ['No special action needed based on text alone.'],
          }),
        }),
      },
    });

    const first = createMockRes();
    await handler(
      createMockReq({
        body: { mode: 'content', content: 'Mix 2 cups of flour with 1 cup of sugar and bake.' },
      }),
      first.res,
    );
    expect(first.state.statusCode).toBe(200);

    const second = createMockRes();
    await handler(
      createMockReq({
        body: { mode: 'content', content: 'Mix 2 cups of flour with 1 cup of sugar and bake.' },
      }),
      second.res,
    );
    expect(second.state.statusCode).toBe(429);
    expect(second.state.headers['retry-after']).toBeDefined();
    expect(second.state.body).toMatchObject({ error: 'rate_limited' });
  });

  it('logs metadata only and never logs submitted content or model output', async () => {
    const logs: Record<string, unknown>[] = [];
    const secretMarker = 'SENSITIVE_USER_OTP_998877';
    const input = `Please do not share ${secretMarker} with anyone calling from support.`;

    const handler = createAnalyzeHandler({
      log: (entry) => logs.push(entry),
      analyzeOptions: {
        generateFn: async () => ({
          text: JSON.stringify({
            risk_level: 'no_strong_indicators',
            summary: 'Standard OTP delivery warning telling the user not to share it.',
            evidence: [
              {
                observation: 'Explicitly instructs the recipient not to share the code.',
                quoted_text: `do not share ${secretMarker} with anyone`,
                interpretation: 'Consistent with legitimate OTP delivery warnings.',
                confidence: 'low',
              },
            ],
            manipulation_stages: [],
            unknowns: ['Actual sender phone number or SMS header is not included.'],
            recommended_actions: ['Never share your OTP if someone calls asking for it.'],
          }),
        }),
      },
    });

    const { res, state } = createMockRes();
    await handler(createMockReq({ body: { mode: 'content', content: input } }), res);

    expect(state.statusCode).toBe(200);
    expect(logs).toHaveLength(1);
    const serialized = JSON.stringify(logs[0]);
    expect(serialized).not.toContain(secretMarker);
    expect(serialized).not.toContain('Standard OTP delivery warning');
    expect(logs[0]).toMatchObject({
      event: 'analyze',
      mode: 'content',
      inputLength: input.length,
      status: 200,
    });
  });

  it('handles OPTIONS preflight with extension-safe CORS headers', async () => {
    const handler = createAnalyzeHandler({ log: () => {} });
    const { res, state } = createMockRes();
    await handler(
      createMockReq({
        method: 'OPTIONS',
        headers: { origin: 'chrome-extension://abcdefghijklmnop' },
      }),
      res,
    );

    expect(state.statusCode).toBe(204);
    expect(state.headers['access-control-allow-origin']).toBe(
      'chrome-extension://abcdefghijklmnop',
    );
    expect(state.headers['access-control-allow-methods']).toBe('POST, OPTIONS');
  });

  it('does not set Allow-Origin for untrusted external origins', async () => {
    const handler = createAnalyzeHandler({ log: () => {} });
    const { res, state } = createMockRes();
    await handler(
      createMockReq({
        method: 'OPTIONS',
        headers: { origin: 'https://evil.example' },
      }),
      res,
    );

    expect(state.statusCode).toBe(204);
    expect(state.headers['access-control-allow-origin']).toBeUndefined();
  });
});
