import {
  ApiErrorSchema,
  InvestigationReportSchema,
  type ApiErrorCode,
  type InvestigationMode,
  type InvestigationReport,
} from '../shared/schema';

export const CLIENT_REQUEST_TIMEOUT_MS = 32_000;

export type ClientErrorCode = ApiErrorCode | 'network_error' | 'offline' | 'timeout' | 'cancelled';

export type AnalyzeClientResult =
  | { ok: true; report: InvestigationReport }
  | {
      ok: false;
      error: ClientErrorCode;
      message: string;
      status?: number;
      retryAfterSeconds?: number;
      retryable?: boolean;
    };

export async function analyzeSubmission(
  mode: InvestigationMode,
  content: string,
  externalSignal?: AbortSignal,
  timeoutMs: number = CLIENT_REQUEST_TIMEOUT_MS,
): Promise<AnalyzeClientResult> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      ok: false,
      error: 'offline',
      retryable: true,
      message: 'You appear to be offline. Check your internet connection and try again.',
    };
  }

  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      return {
        ok: false,
        error: 'cancelled',
        retryable: true,
        message: 'Investigation was cancelled.',
      };
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  let response: Response;
  try {
    response = await fetch('/api/analyze', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ mode, content }),
      signal: controller.signal,
    });
  } catch (err) {
    if (timedOut) {
      return {
        ok: false,
        error: 'timeout',
        retryable: true,
        message:
          'The connection is slow or timed out after 32 seconds. Please check your internet and try again.',
      };
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      return {
        ok: false,
        error: 'cancelled',
        retryable: true,
        message: 'Investigation was cancelled.',
      };
    }
    const isOfflineNow = typeof navigator !== 'undefined' && navigator.onLine === false;
    return {
      ok: false,
      error: isOfflineNow ? 'offline' : 'network_error',
      retryable: true,
      message: isOfflineNow
        ? 'Your internet connection dropped. Reconnect and try again.'
        : 'Could not reach the analysis service. Please check your connection and try again.',
    };
  } finally {
    clearTimeout(timeoutId);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    if (response.status === 504) {
      return {
        ok: false,
        error: 'timeout',
        status: 504,
        retryable: true,
        message: 'The server took too long to respond on a slow connection. Please try again.',
      };
    }
    return {
      ok: false,
      error: 'upstream_unavailable',
      status: response.status,
      retryable: response.status >= 500,
      message: 'Received an unreadable response from the server. Please try again.',
    };
  }

  if (!response.ok) {
    const retryAfterRaw = response.headers.get('Retry-After');
    const retryAfterParsed = retryAfterRaw ? Number.parseInt(retryAfterRaw, 10) : NaN;
    const retryAfterSeconds =
      Number.isFinite(retryAfterParsed) && retryAfterParsed > 0 ? retryAfterParsed : undefined;

    const parsedError = ApiErrorSchema.safeParse(payload);
    if (parsedError.success) {
      const code = parsedError.data.error;
      return {
        ok: false,
        error: code,
        status: response.status,
        retryAfterSeconds,
        retryable: code === 'upstream_unavailable' || code === 'invalid_model_output',
        message: parsedError.data.message,
      };
    }
    return {
      ok: false,
      error: response.status === 504 ? 'timeout' : 'upstream_unavailable',
      status: response.status,
      retryAfterSeconds,
      retryable: response.status >= 500,
      message:
        response.status === 504
          ? 'The server timed out waiting for analysis. Please try again.'
          : 'Analysis failed unexpectedly. Please try again.',
    };
  }

  const parsedReport = InvestigationReportSchema.safeParse(payload);
  if (!parsedReport.success) {
    return {
      ok: false,
      error: 'invalid_model_output',
      status: response.status,
      retryable: true,
      message: 'The server returned an incomplete report. Nothing was displayed for your safety.',
    };
  }

  return {
    ok: true,
    report: parsedReport.data,
  };
}
