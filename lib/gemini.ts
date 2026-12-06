import dns from 'node:dns';
import { GoogleGenAI } from '@google/genai';

dns.setDefaultResultOrder('ipv4first');
import {
  CONFIDENCE_LEVELS,
  ModelReportSchema,
  RISK_LEVELS,
  SCAM_CATEGORIES,
  type ApiErrorCode,
  type InvestigationMode,
  type InvestigationReport,
} from '../shared/schema.js';
import { applyGroundingAndConsistencyChecks } from './checks.js';
import { buildUserPrompt, SYSTEM_INSTRUCTION } from './prompts.js';

export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
export const TOTAL_BUDGET_MS = 26_000;
export const FIRST_ATTEMPT_TIMEOUT_MS = 22_000;
export const MIN_RETRY_BUDGET_MS = 8_000;
export const MAX_OUTPUT_TOKENS = 2048;

const BLOCKED_FINISH_REASONS = new Set([
  'SAFETY',
  'PROHIBITED_CONTENT',
  'BLOCKLIST',
  'SPII',
  'RECITATION',
  'IMAGE_SAFETY',
]);

export const MODEL_REPORT_JSON_SCHEMA = {
  type: 'object',
  properties: {
    risk_level: {
      type: 'string',
      enum: [...RISK_LEVELS],
      description: 'Four-level risk classification. Never classify as safe.',
    },
    summary: {
      type: 'string',
      description: 'Concise overall assessment grounded in the submitted text.',
    },
    scam_categories: {
      type: 'array',
      maxItems: 3,
      items: {
        type: 'string',
        enum: [...SCAM_CATEGORIES],
      },
      description:
        'Up to 3 matching scam pattern categories when risk_level is high or suspicious; empty [] otherwise.',
    },
    evidence: {
      type: 'array',
      maxItems: 6,
      items: {
        type: 'object',
        properties: {
          observation: {
            type: 'string',
            description: 'Strictly what is literally visible in the quote.',
          },
          quoted_text: {
            type: 'string',
            description: 'Exact verbatim substring copied from the submitted text.',
          },
          interpretation: {
            type: 'string',
            description: 'Clearly framed inference explaining the potential risk.',
          },
          confidence: {
            type: 'string',
            enum: [...CONFIDENCE_LEVELS],
          },
        },
        required: ['observation', 'quoted_text', 'interpretation', 'confidence'],
        additionalProperties: false,
      },
    },
    manipulation_stages: {
      type: 'array',
      maxItems: 6,
      description: 'Conversation mode only; must be empty [] in content mode.',
      items: {
        type: 'object',
        properties: {
          stage: { type: 'string' },
          explanation: { type: 'string' },
        },
        required: ['stage', 'explanation'],
        additionalProperties: false,
      },
    },
    unknowns: {
      type: 'array',
      minItems: 1,
      maxItems: 6,
      items: { type: 'string' },
      description: 'Important missing information that cannot be verified from text alone.',
    },
    recommended_actions: {
      type: 'array',
      minItems: 1,
      maxItems: 6,
      items: { type: 'string' },
      description: 'Practical safety actions proportional to the assessed risk.',
    },
  },
  required: [
    'risk_level',
    'summary',
    'scam_categories',
    'evidence',
    'manipulation_stages',
    'unknowns',
    'recommended_actions',
  ],
  additionalProperties: false,
} as const;

export interface RawModelResponse {
  text?: string;
  promptFeedback?: {
    blockReason?: string;
  };
  candidates?: Array<{
    finishReason?: string;
  }>;
}

export type GenerateContentFn = (params: {
  model: string;
  systemInstruction: string;
  userPrompt: string;
  abortSignal: AbortSignal;
}) => Promise<RawModelResponse>;

export type AnalyzeOutcome =
  | {
      ok: true;
      report: InvestigationReport;
      droppedEvidenceCount: number;
    }
  | {
      ok: false;
      status: number;
      error: ApiErrorCode;
      message: string;
    };

export interface AnalyzeOptions {
  apiKey?: string;
  model?: string;
  totalBudgetMs?: number;
  firstAttemptTimeoutMs?: number;
  generateFn?: GenerateContentFn;
}

function getHttpStatus(err: unknown): number | undefined {
  if (!err || typeof err !== 'object') return undefined;
  const record = err as Record<string, unknown>;
  if (typeof record.status === 'number') return record.status;
  if (typeof record.statusCode === 'number') return record.statusCode;
  return undefined;
}

function isTimeoutError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const record = err as Record<string, unknown>;
  if (record.name === 'AbortError' || record.name === 'TimeoutError') return true;
  if (typeof record.message === 'string' && /timeout|aborted/i.test(record.message)) return true;
  return false;
}

function isRetryableError(err: unknown): boolean {
  if (isTimeoutError(err)) return true;
  const status = getHttpStatus(err);
  if (status !== undefined && status >= 500 && status < 600) return true;
  if (err && typeof err === 'object') {
    const code = (err as Record<string, unknown>).code;
    if (
      code === 'ECONNRESET' ||
      code === 'ETIMEDOUT' ||
      code === 'ECONNREFUSED' ||
      code === 'UND_ERR_CONNECT_TIMEOUT'
    ) {
      return true;
    }
    const message = (err as Record<string, unknown>).message;
    if (typeof message === 'string' && /fetch failed|network|5\d\d/i.test(message)) {
      return true;
    }
  }
  return false;
}

function createSdkGenerateFn(apiKey: string): GenerateContentFn {
  const ai = new GoogleGenAI({ apiKey });

  return async ({ model, systemInstruction, userPrompt, abortSignal }) => {
    const response = await ai.models.generateContent({
      model,
      contents: userPrompt,
      config: {
        systemInstruction,
        temperature: 0.1,
        maxOutputTokens: MAX_OUTPUT_TOKENS,
        responseMimeType: 'application/json',
        responseJsonSchema: MODEL_REPORT_JSON_SCHEMA,
        abortSignal,
      },
    });

    return {
      text: response.text,
      promptFeedback: response.promptFeedback
        ? { blockReason: response.promptFeedback.blockReason }
        : undefined,
      candidates: response.candidates?.map((c) => ({
        finishReason: c.finishReason,
      })),
    };
  };
}

async function callWithTimeout(
  generateFn: GenerateContentFn,
  params: {
    model: string;
    systemInstruction: string;
    userPrompt: string;
  },
  timeoutMs: number,
): Promise<RawModelResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new DOMException('Request timed out', 'TimeoutError'));
  }, timeoutMs);

  try {
    return await generateFn({
      ...params,
      abortSignal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function analyzeWithGemini(
  mode: InvestigationMode,
  content: string,
  options: AnalyzeOptions = {},
): Promise<AnalyzeOutcome> {
  const generateFn =
    options.generateFn ??
    (() => {
      const apiKey = options.apiKey ?? process.env.GEMINI_API_KEY;
      if (!apiKey || apiKey.trim().length === 0) {
        return null;
      }
      return createSdkGenerateFn(apiKey);
    })();

  if (!generateFn) {
    return {
      ok: false,
      status: 502,
      error: 'upstream_unavailable',
      message: 'AI analysis service is not configured on the server.',
    };
  }

  const model = options.model ?? process.env.GEMINI_MODEL ?? DEFAULT_GEMINI_MODEL;
  const totalBudgetMs = options.totalBudgetMs ?? TOTAL_BUDGET_MS;
  const firstAttemptTimeoutMs = options.firstAttemptTimeoutMs ?? FIRST_ATTEMPT_TIMEOUT_MS;
  const deadline = Date.now() + totalBudgetMs;
  const userPrompt = buildUserPrompt(mode, content);

  let rawResponse: RawModelResponse | undefined;
  let lastError: unknown;

  for (let attempt = 0; attempt < 2; attempt++) {
    const remainingMs = deadline - Date.now();
    if (attempt === 1 && remainingMs < MIN_RETRY_BUDGET_MS) {
      break;
    }

    const timeoutMs =
      attempt === 0 ? Math.min(firstAttemptTimeoutMs, Math.max(1000, remainingMs)) : remainingMs;

    try {
      rawResponse = await callWithTimeout(
        generateFn,
        {
          model,
          systemInstruction: SYSTEM_INSTRUCTION,
          userPrompt,
        },
        timeoutMs,
      );
      lastError = undefined;
      break;
    } catch (err) {
      lastError = err;
      if (!isRetryableError(err)) {
        break;
      }
    }
  }

  if (lastError !== undefined || !rawResponse) {
    const status = getHttpStatus(lastError);
    if (status === 429) {
      return {
        ok: false,
        status: 429,
        error: 'rate_limited',
        message: 'AI service rate limit reached. Please wait a moment and try again.',
      };
    }

    return {
      ok: false,
      status: 502,
      error: 'upstream_unavailable',
      message: isTimeoutError(lastError)
        ? 'Analysis timed out before completing. Please try again.'
        : 'AI analysis service is temporarily unavailable. Please try again shortly.',
    };
  }

  const promptBlockReason = rawResponse.promptFeedback?.blockReason;
  const finishReason = rawResponse.candidates?.[0]?.finishReason;
  if (
    (promptBlockReason && promptBlockReason !== 'BLOCKED_REASON_UNSPECIFIED') ||
    (finishReason && BLOCKED_FINISH_REASONS.has(finishReason))
  ) {
    return {
      ok: false,
      status: 422,
      error: 'analysis_blocked',
      message:
        'This submission could not be analyzed because it triggered upstream content safety filters.',
    };
  }

  const text = rawResponse.text?.trim();
  if (!text) {
    return {
      ok: false,
      status: 502,
      error: 'invalid_model_output',
      message: 'AI service returned an empty response.',
    };
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(text);
  } catch {
    return {
      ok: false,
      status: 502,
      error: 'invalid_model_output',
      message: 'AI service returned malformed JSON output.',
    };
  }

  const validated = ModelReportSchema.safeParse(parsedJson);
  if (!validated.success) {
    return {
      ok: false,
      status: 502,
      error: 'invalid_model_output',
      message: 'AI service output did not match the required report schema.',
    };
  }

  const checked = applyGroundingAndConsistencyChecks(validated.data, content, mode);
  if (!checked.ok) {
    return {
      ok: false,
      status: 502,
      error: 'invalid_model_output',
      message: checked.message,
    };
  }

  return {
    ok: true,
    report: checked.report,
    droppedEvidenceCount: checked.droppedEvidenceCount,
  };
}
