import { z } from 'zod';

export const INVESTIGATION_MODES = ['content', 'conversation'] as const;
export type InvestigationMode = (typeof INVESTIGATION_MODES)[number];

export const RISK_LEVELS = [
  'high',
  'suspicious',
  'uncertain',
  'no_strong_indicators',
] as const;
export type RiskLevel = (typeof RISK_LEVELS)[number];

export const CONFIDENCE_LEVELS = ['high', 'medium', 'low'] as const;
export type ConfidenceLevel = (typeof CONFIDENCE_LEVELS)[number];

export const SCAM_CATEGORIES = [
  'otp_credential',
  'advance_fee_lottery',
  'job_task_scam',
  'remote_access',
  'impersonation_kyc',
  'investment_crypto',
  'other',
] as const;
export type ScamCategory = (typeof SCAM_CATEGORIES)[number];

export const MIN_CONTENT_LENGTH = 20;
export const MAX_CONTENT_LENGTH = 8000;
export const MAX_BODY_BYTES = 24 * 1024;

// Strip NUL bytes, unsafe C0/C1 control chars (preserving \t, \n, \r),
// and Unicode bidirectional override characters used for spoofing.
const UNSAFE_CONTROL_AND_BIDI_RE =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

export function sanitizeTextInput(input: string): string {
  return input.replace(UNSAFE_CONTROL_AND_BIDI_RE, '');
}

export const AnalyzeRequestSchema = z
  .object({
    mode: z.enum(INVESTIGATION_MODES, {
      errorMap: () => ({ message: 'Mode must be "content" or "conversation".' }),
    }),
    content: z
      .string({
        required_error: 'Content is required.',
        invalid_type_error: 'Content must be text.',
      })
      .transform(sanitizeTextInput)
      .pipe(
        z
          .string()
          .refine((val) => val.trim().length >= MIN_CONTENT_LENGTH, {
            message: `Please add more context (at least ${MIN_CONTENT_LENGTH} non-whitespace characters).`,
          })
          .refine((val) => val.length <= MAX_CONTENT_LENGTH, {
            message: `Content exceeds the ${MAX_CONTENT_LENGTH.toLocaleString()} character limit.`,
          }),
      ),
  })
  .strict();
export type AnalyzeRequest = z.infer<typeof AnalyzeRequestSchema>;

export const EvidenceItemSchema = z.object({
  observation: z.string().trim().min(1).max(320),
  quoted_text: z.string().trim().min(1).max(360),
  interpretation: z.string().trim().min(1).max(360),
  confidence: z.enum(CONFIDENCE_LEVELS),
});
export type EvidenceItem = z.infer<typeof EvidenceItemSchema>;

export const ManipulationStageSchema = z.object({
  stage: z.string().trim().min(1).max(120),
  explanation: z.string().trim().min(1).max(360),
});
export type ManipulationStage = z.infer<typeof ManipulationStageSchema>;

export const ModelReportSchema = z.object({
  risk_level: z.enum(RISK_LEVELS),
  summary: z.string().trim().min(1).max(700),
  scam_categories: z.array(z.enum(SCAM_CATEGORIES)).max(3).default([]),
  evidence: z.array(EvidenceItemSchema).max(6),
  manipulation_stages: z.array(ManipulationStageSchema).max(6),
  unknowns: z.array(z.string().trim().min(1).max(320)).min(1).max(6),
  recommended_actions: z.array(z.string().trim().min(1).max(320)).min(1).max(6),
});
export type ModelReport = z.infer<typeof ModelReportSchema>;

export const UrlInspectionResultSchema = z.object({
  url: z.string(),
  domain: z.string(),
  status: z.enum(['ok', 'blocked', 'error']),
  http_status: z.number().int().nullable(),
  final_domain: z.string().nullable(),
  redirected: z.boolean(),
  domain_age_days: z.number().int().nonnegative().nullable(),
  registered_at: z.string().nullable(),
  registrar: z.string().nullable(),
  ssl_valid: z.boolean().nullable(),
  ssl_issuer: z.string().nullable(),
  ssl_expires_at: z.string().nullable(),
  page_title: z.string().nullable(),
  meta_description: z.string().nullable(),
  error: z.string().nullable(),
});
export type UrlInspectionResult = z.infer<typeof UrlInspectionResultSchema>;

export const InvestigationReportSchema = ModelReportSchema.extend({
  mode: z.enum(INVESTIGATION_MODES),
  url_inspections: z.array(UrlInspectionResultSchema).max(2).optional(),
});
export type InvestigationReport = z.infer<typeof InvestigationReportSchema>;

export const ERROR_CODES = [
  'invalid_input',
  'method_not_allowed',
  'forbidden_origin',
  'unsupported_media_type',
  'payload_too_large',
  'rate_limited',
  'upstream_unavailable',
  'invalid_model_output',
  'analysis_blocked',
] as const;
export type ApiErrorCode = (typeof ERROR_CODES)[number];

export const ApiErrorSchema = z.object({
  error: z.enum(ERROR_CODES),
  message: z.string().min(1),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;

export const HealthResponseSchema = z.object({
  ok: z.literal(true),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;
