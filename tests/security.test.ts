import { describe, expect, it } from 'vitest';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createAnalyzeHandler } from '../api/analyze.js';
import { InMemoryDuplicateGuard, InMemoryRateLimiter } from '../lib/checks.js';
import { extractHtmlMetadata } from '../lib/urlInspector.js';
import { AnalyzeRequestSchema, sanitizeTextInput } from '../shared/schema.js';

function createMockRes() {
  const state: {
    statusCode: number;
    headers: Record<string, string>;
    body: unknown;
  } = { statusCode: 200, headers: {}, body: undefined };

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
    headers: {
      'content-type': 'application/json',
      host: 'scamproof.vercel.app',
      'x-forwarded-for': '203.0.113.99',
    },
    body: {
      mode: 'content',
      content: 'This is a sufficiently long test input for security validation checks.',
    },
    socket: { remoteAddress: '127.0.0.1' },
    ...overrides,
  } as unknown as VercelRequest;
}

const okAnalyzeOptions = {
  generateFn: async () => ({
    text: JSON.stringify({
      risk_level: 'no_strong_indicators',
      summary: 'No strong indicators found.',
      scam_categories: [],
      evidence: [],
      manipulation_stages: [],
      unknowns: ['Sender identity is unknown.'],
      recommended_actions: ['Verify through official channels.'],
    }),
  }),
};

describe('XSS & Input Sanitization', () => {
  it('strips NUL bytes, unsafe control chars, and bidi overrides while keeping newlines & Hindi', () => {
    const dirty = 'नमस्ते\u0000\u0007\u202Eabc\u2066\nLine 2';
    expect(sanitizeTextInput(dirty)).toBe('नमस्तेabc\nLine 2');
  });

  it('rejects unexpected extra keys via strict AnalyzeRequestSchema', () => {
    const parsed = AnalyzeRequestSchema.safeParse({
      mode: 'content',
      content: 'Valid content longer than twenty characters.',
      extraField: 'unexpected',
    });
    expect(parsed.success).toBe(false);
  });

  it('strips nested HTML tags and control characters from extracted page metadata', () => {
    const html = `
      <html>
        <head>
          <title>Alert <script>alert(1)</script> Portal\u202E</title>
          <meta name="description" content="Click <b>here</b>\u0000 now" />
        </head>
      </html>
    `;
    const meta = extractHtmlMetadata(html);
    expect(meta.title).toBe('Alert alert(1) Portal');
    expect(meta.description).toBe('Click here now');
  });
});

describe('API Misuse & CSRF Protection', () => {
  it('rejects POST requests from untrusted Origin with 403 forbidden_origin', async () => {
    const handler = createAnalyzeHandler({ log: () => {}, analyzeOptions: okAnalyzeOptions });
    const { res, state } = createMockRes();

    await handler(
      createMockReq({
        headers: {
          'content-type': 'application/json',
          host: 'scamproof.vercel.app',
          origin: 'https://evil-attacker.example',
        },
      }),
      res,
    );

    expect(state.statusCode).toBe(403);
    expect(state.body).toMatchObject({ error: 'forbidden_origin' });
  });

  it('allows same-origin POST requests matching Host header', async () => {
    const handler = createAnalyzeHandler({
      log: () => {},
      analyzeOptions: okAnalyzeOptions,
      inspectUrlsFn: async () => [],
    });
    const { res, state } = createMockRes();

    await handler(
      createMockReq({
        headers: {
          'content-type': 'application/json',
          host: 'scamproof.vercel.app',
          origin: 'https://scamproof.vercel.app',
          'x-forwarded-for': '198.51.100.12',
        },
      }),
      res,
    );

    expect(state.statusCode).toBe(200);
  });

  it('allows https://scam-proof.vercel.app and its preview subdomains while rejecting other vercel.app origins', async () => {
    const handler = createAnalyzeHandler({
      log: () => {},
      analyzeOptions: okAnalyzeOptions,
      inspectUrlsFn: async () => [],
    });

    const prod = createMockRes();
    await handler(
      createMockReq({
        method: 'OPTIONS',
        headers: { origin: 'https://scam-proof.vercel.app' },
      }),
      prod.res,
    );
    expect(prod.state.statusCode).toBe(204);
    expect(prod.state.headers['access-control-allow-origin']).toBe(
      'https://scam-proof.vercel.app',
    );

    const preview = createMockRes();
    await handler(
      createMockReq({
        method: 'OPTIONS',
        headers: { origin: 'https://scam-proof-git-main.vercel.app' },
      }),
      preview.res,
    );
    expect(preview.state.statusCode).toBe(204);
    expect(preview.state.headers['access-control-allow-origin']).toBe(
      'https://scam-proof-git-main.vercel.app',
    );

    const otherApp = createMockRes();
    await handler(
      createMockReq({
        headers: {
          'content-type': 'application/json',
          host: 'scam-proof.vercel.app',
          origin: 'https://unrelated-app.vercel.app',
        },
      }),
      otherApp.res,
    );
    expect(otherApp.state.statusCode).toBe(403);
    expect(otherApp.state.body).toMatchObject({ error: 'forbidden_origin' });
  });

  it('rejects non-JSON Content-Type with 415 unsupported_media_type', async () => {
    const handler = createAnalyzeHandler({ log: () => {}, analyzeOptions: okAnalyzeOptions });
    const { res, state } = createMockRes();

    await handler(
      createMockReq({
        headers: {
          'content-type': 'application/x-www-form-urlencoded',
          host: 'scamproof.vercel.app',
        },
      }),
      res,
    );

    expect(state.statusCode).toBe(415);
    expect(state.body).toMatchObject({ error: 'unsupported_media_type' });
  });

  it('rejects prototype-pollution JSON keys with 400 invalid_input', async () => {
    const handler = createAnalyzeHandler({ log: () => {}, analyzeOptions: okAnalyzeOptions });
    const { res, state } = createMockRes();

    await handler(
      createMockReq({
        body: '{"mode":"content","content":"Valid text longer than twenty chars","constructor":{"prototype":{"pwned":true}}}',
      }),
      res,
    );

    expect(state.statusCode).toBe(400);
    expect(state.body).toMatchObject({ error: 'invalid_input' });
  });

  it('throttles repeated identical duplicate submissions with 429', async () => {
    const handler = createAnalyzeHandler({
      rateLimiter: new InMemoryRateLimiter({ windowMs: 60_000, maxRequests: 15 }),
      duplicateGuard: new InMemoryDuplicateGuard(60_000, 2),
      log: () => {},
      analyzeOptions: okAnalyzeOptions,
      inspectUrlsFn: async () => [],
    });

    for (let i = 0; i < 2; i++) {
      const attempt = createMockRes();
      await handler(createMockReq(), attempt.res);
      expect(attempt.state.statusCode).toBe(200);
    }

    const blocked = createMockRes();
    await handler(createMockReq(), blocked.res);
    expect(blocked.state.statusCode).toBe(429);
    expect(blocked.state.body).toMatchObject({ error: 'rate_limited' });
  });
});
