import { afterEach, describe, expect, it, vi } from 'vitest';
import { analyzeSubmission } from '../src/api.js';

describe('analyzeSubmission client helper', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns validated report on 200 OK', async () => {
    const validReport = {
      mode: 'content',
      risk_level: 'suspicious',
      summary: 'Contains urgency and unverified payment request.',
      evidence: [
        {
          observation: 'Asks for payment within 2 hours.',
          quoted_text: 'pay Rs 1999 within 2 hours',
          interpretation: 'Artificial urgency is a common scam tactic.',
          confidence: 'medium',
        },
      ],
      manipulation_stages: [],
      unknowns: ['Sender identity cannot be verified from text.'],
      recommended_actions: ['Do not send money before verifying independently.'],
    };

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(validReport), { status: 200 })),
    );

    const result = await analyzeSubmission(
      'content',
      'Please pay Rs 1999 within 2 hours to confirm.',
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.report.risk_level).toBe('suspicious');
      expect(result.report.mode).toBe('content');
    }
  });

  it('never accepts a partial or invalid report on 200 OK', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ risk_level: 'high' }), { status: 200 })),
    );

    const result = await analyzeSubmission(
      'content',
      'Please pay Rs 1999 within 2 hours to confirm.',
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe('invalid_model_output');
    }
  });

  it('returns typed error and Retry-After seconds on 429 responses', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              error: 'rate_limited',
              message: 'Too many requests. Please wait 30 seconds.',
            }),
            { status: 429, headers: { 'Retry-After': '30' } },
          ),
      ),
    );

    const result = await analyzeSubmission(
      'content',
      'Please pay Rs 1999 within 2 hours to confirm.',
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe('rate_limited');
      expect(result.status).toBe(429);
      expect(result.retryAfterSeconds).toBe(30);
    }
  });

  it('handles network failures cleanly', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );

    const result = await analyzeSubmission(
      'content',
      'Please pay Rs 1999 within 2 hours to confirm.',
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe('network_error');
      expect(result.retryable).toBe(true);
    }
  });

  it('detects offline browser state before calling fetch', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    vi.stubGlobal('navigator', { onLine: false });

    const result = await analyzeSubmission(
      'content',
      'Please pay Rs 1999 within 2 hours to confirm.',
    );
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe('offline');
      expect(result.retryable).toBe(true);
    }
  });

  it('times out cleanly on very slow connections', async () => {
    vi.stubGlobal('navigator', { onLine: true });
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init?: RequestInit) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              reject(new DOMException('Aborted', 'AbortError'));
            });
          }),
      ),
    );

    const result = await analyzeSubmission(
      'content',
      'Please pay Rs 1999 within 2 hours to confirm.',
      undefined,
      30,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe('timeout');
      expect(result.retryable).toBe(true);
    }
  });

  it('handles 504 gateway timeout cleanly', async () => {
    vi.stubGlobal('navigator', { onLine: true });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('Gateway Timeout', { status: 504 })),
    );

    const result = await analyzeSubmission(
      'content',
      'Please pay Rs 1999 within 2 hours to confirm.',
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe('timeout');
      expect(result.status).toBe(504);
      expect(result.retryable).toBe(true);
    }
  });
});
