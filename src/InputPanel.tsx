import { useEffect, useId, useState } from 'react';
import {
  AlertCircle,
  FileText,
  FlaskConical,
  Info,
  Lightbulb,
  Loader2,
  MessageSquareText,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import {
  MAX_CONTENT_LENGTH,
  MIN_CONTENT_LENGTH,
  type InvestigationMode,
} from '../shared/schema';
import { matchSelfSiteUrl } from '../shared/selfCheck';
import { SAMPLE_CASES, type SampleCase } from './demoData';

const WORKSPACE_TIPS: string[] = [
  'Try pasting https://scam-proof.vercel.app/ in the box to see ScamProof inspect itself.',
  'Legitimate banks never ask you to read back an OTP or install screen-sharing apps like AnyDesk.',
  'Prepaid "VIP task" chats often pay a small reward first to earn trust before asking for deposits.',
  'Use Conversation mode for WhatsApp or Telegram chats so ScamProof can map escalation stages.',
  'Always remove passwords, PINs, and government ID numbers before pasting any message.',
  'Check the Unknowns section—no red flags in text never guarantees a sender is real.',
  'A domain registered less than 30 days ago in URL Signals is a strong warning sign.',
  'Highlight suspicious text on any site and right-click "Investigate with ScamProof" with our Chrome Extension.',
];

export interface InputPanelProps {
  mode: InvestigationMode;
  content: string;
  isLoading: boolean;
  isOnline?: boolean;
  isSlowConnection?: boolean;
  canRetry?: boolean;
  cooldownSeconds: number;
  isRateLimited: boolean;
  demoMode?: boolean;
  errorMessage: string | null;
  validationMessage: string | null;
  onModeChange: (mode: InvestigationMode) => void;
  onContentChange: (content: string) => void;
  onToggleDemoMode?: (enabled: boolean) => void;
  onSubmit: () => void;
  onCancelRequest?: () => void;
  onClearError: () => void;
}

export function InputPanel({
  mode,
  content,
  isLoading,
  isOnline = true,
  isSlowConnection = false,
  canRetry = false,
  cooldownSeconds,
  isRateLimited,
  demoMode = false,
  errorMessage,
  validationMessage,
  onModeChange,
  onContentChange,
  onToggleDemoMode,
  onSubmit,
  onCancelRequest,
  onClearError,
}: InputPanelProps) {
  const textareaId = useId();
  const [tipIndex, setTipIndex] = useState<number | null>(() =>
    Math.random() < 0.75 ? Math.floor(Math.random() * WORKSPACE_TIPS.length) : null,
  );

  useEffect(() => {
    const interval = setInterval(() => {
      setTipIndex((prev) => {
        if (prev === null && Math.random() < 0.5) {
          return Math.floor(Math.random() * WORKSPACE_TIPS.length);
        }
        if (prev !== null) {
          return (prev + 1 + Math.floor(Math.random() * (WORKSPACE_TIPS.length - 1))) % WORKSPACE_TIPS.length;
        }
        return null;
      });
    }, 25_000);
    return () => clearInterval(interval);
  }, []);
  const trimmedLength = content.trim().length;
  const charCount = content.length;
  const isOverLimit = charCount > MAX_CONTENT_LENGTH;
  const isTooShort = trimmedLength > 0 && trimmedLength < MIN_CONTENT_LENGTH;
  const isCoolingDown = !demoMode && cooldownSeconds > 0;
  const isSelfSiteCheck = Boolean(matchSelfSiteUrl(content));
  const blockedOffline = !demoMode && !isOnline && !isSelfSiteCheck;
  const canSubmit =
    !isLoading &&
    !isCoolingDown &&
    !blockedOffline &&
    trimmedLength >= MIN_CONTENT_LENGTH &&
    !isOverLimit;

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isLoading) return;
    onSubmit();
  }

  function handleLoadSample(sample: SampleCase) {
    if (isLoading) return;
    onClearError();
    onModeChange(sample.mode);
    onContentChange(sample.text);
  }

  return (
    <div className="space-y-5">
      {tipIndex !== null && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-600 shadow-xs">
          <div className="flex min-w-0 items-center gap-2">
            <Lightbulb className="h-3.5 w-3.5 shrink-0 text-amber-500" />
            <span className="leading-snug font-medium text-slate-700">
              {WORKSPACE_TIPS[tipIndex]}
            </span>
          </div>
          <button
            type="button"
            aria-label="Dismiss tip"
            onClick={() => setTipIndex(null)}
            className="shrink-0 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      <form
        onSubmit={handleFormSubmit}
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"
        noValidate
      >
        <div className="mb-5">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            1. Select investigation mode
          </span>
          <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              disabled={isLoading}
              onClick={() => onModeChange('content')}
              aria-pressed={mode === 'content'}
              className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                mode === 'content'
                  ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
                  : 'border-slate-200 bg-slate-50/70 text-slate-800 hover:border-slate-300 hover:bg-slate-100/70'
              } disabled:cursor-not-allowed disabled:opacity-60`}
            >
              <FileText className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <div className="text-sm font-semibold">Content investigation</div>
                <div
                  className={`mt-0.5 text-xs ${
                    mode === 'content' ? 'text-slate-300' : 'text-slate-600'
                  }`}
                >
                  Single SMS, email, job offer, or pasted URL string
                </div>
              </div>
            </button>

            <button
              type="button"
              disabled={isLoading}
              onClick={() => onModeChange('conversation')}
              aria-pressed={mode === 'conversation'}
              className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                mode === 'conversation'
                  ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
                  : 'border-slate-200 bg-slate-50/70 text-slate-800 hover:border-slate-300 hover:bg-slate-100/70'
              } disabled:cursor-not-allowed disabled:opacity-60`}
            >
              <MessageSquareText className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <div className="text-sm font-semibold">Conversation investigation</div>
                <div
                  className={`mt-0.5 text-xs ${
                    mode === 'conversation' ? 'text-slate-300' : 'text-slate-600'
                  }`}
                >
                  Multi-message chat transcript &amp; manipulation stages
                </div>
              </div>
            </button>
          </div>
        </div>

        <div className="mb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor={textareaId}
              className="text-xs font-semibold uppercase tracking-wider text-slate-500"
            >
              2. Paste suspicious text or transcript
            </label>
            {content.length > 0 && (
              <button
                type="button"
                disabled={isLoading}
                onClick={() => {
                  onClearError();
                  onContentChange('');
                }}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear
              </button>
            )}
          </div>

          <textarea
            id={textareaId}
            rows={8}
            value={content}
            disabled={isLoading}
            onChange={(e) => {
              if (errorMessage) onClearError();
              onContentChange(e.target.value);
            }}
            placeholder={
              mode === 'content'
                ? 'Paste a single message, email, offer, or suspicious text here (Hindi, Marathi, Hinglish, or English)...'
                : 'Paste the multi-message conversation or chat export here (include speaker labels if present)...'
            }
            className={`mt-2 w-full resize-y rounded-xl border bg-white p-3.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
              isOverLimit
                ? 'border-rose-400 focus:ring-rose-200'
                : 'border-slate-300 focus:border-slate-900 focus:ring-slate-200'
            } disabled:bg-slate-50 disabled:text-slate-500`}
          />

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="min-h-[1.25rem]">
              {isOverLimit ? (
                <span className="font-medium text-rose-600">
                  Input exceeds {MAX_CONTENT_LENGTH.toLocaleString()} characters. Please shorten it.
                </span>
              ) : isTooShort ? (
                <span className="font-medium text-amber-700">
                  Add more context — enter at least {MIN_CONTENT_LENGTH} characters (
                  {MIN_CONTENT_LENGTH - trimmedLength} more needed).
                </span>
              ) : validationMessage ? (
                <span className="font-medium text-amber-700">{validationMessage}</span>
              ) : (
                <span className="text-slate-500">
                  Submitted text is treated as untrusted data. Quotes stay in original script.
                </span>
              )}
            </div>

            <span
              className={`font-mono tabular-nums ${
                isOverLimit ? 'font-semibold text-rose-600' : 'text-slate-500'
              }`}
            >
              {charCount.toLocaleString()} / {MAX_CONTENT_LENGTH.toLocaleString()}
            </span>
          </div>
        </div>

        {/* Sample inputs (P1) */}
        <div className="mb-5 rounded-xl border border-slate-200/80 bg-slate-50 p-3">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-slate-600">
            <Sparkles className="h-3.5 w-3.5 text-slate-500" />
            Try a sample scenario:
          </div>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_CASES.map((sample) => (
              <button
                key={sample.id}
                type="button"
                disabled={isLoading}
                onClick={() => handleLoadSample(sample)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {sample.label}
              </button>
            ))}
          </div>
        </div>

        {/* Local dev-only Demo Mode toggle (hidden in production build) */}
        {import.meta.env.DEV && onToggleDemoMode && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50/60 px-3.5 py-2.5">
            <div className="flex items-start gap-2.5">
              <FlaskConical className="mt-0.5 h-4 w-4 shrink-0 text-indigo-700" />
              <div>
                <div className="text-xs font-semibold text-indigo-950">
                  Demo Mode (No API) — Local Dev Only
                </div>
                <div className="text-[11px] text-indigo-800">
                  Returns pre-built reports for sample scenarios so UI testing uses zero Gemini
                  quota.
                </div>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={demoMode}
              disabled={isLoading}
              onClick={() => onToggleDemoMode(!demoMode)}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-400 ${
                demoMode ? 'bg-indigo-600' : 'bg-slate-300'
              }`}
            >
              <span className="sr-only">Toggle Demo Mode (No API)</span>
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                  demoMode ? 'translate-x-5' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>
        )}

        {!isOnline && !demoMode && (
          <div
            role="status"
            className="mb-5 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-950"
          >
            <WifiOff className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <div>
              <div className="font-semibold">You are currently offline</div>
              <p className="mt-0.5 text-xs text-amber-900">
                Reconnect to the internet to run live investigations.
              </p>
            </div>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className={`mb-5 flex flex-wrap items-start gap-3 rounded-xl border p-3.5 text-sm ${
              isRateLimited
                ? 'border-amber-200 bg-amber-50 text-amber-950'
                : 'border-rose-200 bg-rose-50 text-rose-900'
            }`}
          >
            <AlertCircle
              className={`mt-0.5 h-5 w-5 shrink-0 ${
                isRateLimited ? 'text-amber-600' : 'text-rose-600'
              }`}
            />
            <div className="min-w-0 flex-1">
              <div className="font-semibold">
                {isRateLimited
                  ? 'Rate limit reached — please wait'
                  : 'Investigation could not be completed'}
              </div>
              <p className={`mt-0.5 ${isRateLimited ? 'text-amber-900' : 'text-rose-800'}`}>
                {errorMessage}
              </p>
              {isRateLimited && isCoolingDown && (
                <p className="mt-1 text-xs font-medium text-amber-800">
                  Next request available in {cooldownSeconds}s (15 requests/min limit).
                </p>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              {canRetry && !isCoolingDown && isOnline && (
                <button
                  type="button"
                  onClick={onSubmit}
                  className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-white px-2.5 py-1 text-xs font-semibold text-rose-800 hover:bg-rose-100"
                >
                  <RefreshCw className="h-3 w-3" />
                  Retry
                </button>
              )}
              <button
                type="button"
                onClick={onClearError}
                className={`rounded-md px-2 py-1 text-xs font-medium ${
                  isRateLimited
                    ? 'text-amber-800 hover:bg-amber-100'
                    : 'text-rose-700 hover:bg-rose-100'
                }`}
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {isLoading && (
          <div
            role="status"
            aria-live="polite"
            className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-700"
          >
            <div className="flex items-center gap-3">
              <Loader2 className="h-5 w-5 shrink-0 animate-spin text-slate-700" />
              <div>
                <div className="font-medium text-slate-900">
                  {isSlowConnection
                    ? 'Still working — slow connection detected...'
                    : 'Running evidence-grounded investigation...'}
                </div>
                <div className="text-xs text-slate-500">
                  {isSlowConnection
                    ? 'Waiting for server response (up to 32s timeout). You can wait or cancel.'
                    : 'Verification and schema checks can take up to 30 seconds.'}
                </div>
              </div>
            </div>
            {onCancelRequest && (
              <button
                type="button"
                onClick={onCancelRequest}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                <X className="h-3.5 w-3.5" />
                Cancel
              </button>
            )}
          </div>
        )}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="submit"
            disabled={!canSubmit}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 sm:w-auto"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Investigating...
              </>
            ) : isCoolingDown ? (
              <>
                <ShieldAlert className="h-4 w-4" />
                Wait {cooldownSeconds}s...
              </>
            ) : blockedOffline ? (
              <>
                <WifiOff className="h-4 w-4" />
                Offline — Reconnect to Analyze
              </>
            ) : demoMode ? (
              <>
                <FlaskConical className="h-4 w-4" />
                Preview Demo Report (Offline)
              </>
            ) : (
              <>
                <ShieldAlert className="h-4 w-4" />
                Analyze {mode === 'content' ? 'Content' : 'Conversation'}
              </>
            )}
          </button>

          <span className="text-xs text-slate-500">
            No partial or unverified reports are ever displayed.
          </span>
        </div>
      </form>

      {/* Privacy & Scope Honesty Notice */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white/80 p-4 text-xs text-slate-600 sm:grid-cols-2 sm:p-5">
        <div className="flex items-start gap-2.5">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
          <div>
            <div className="font-semibold text-slate-800">Privacy &amp; AI Processing</div>
            <p className="mt-1 leading-relaxed">
              Submitted text is sent to Google&apos;s Gemini API for real-time analysis and is not
              stored or logged by ScamProof. Free-tier Gemini API inputs may be used to improve
              Google products, so remove passwords, PINs, or private ID numbers before pasting.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-2.5">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
          <div>
            <div className="font-semibold text-slate-800">Investigation Scope</div>
            <p className="mt-1 leading-relaxed">
              Evaluates submitted text plus bounded passive checks (RDAP domain age, SSL status, and
              page title/meta) on up to 2 detected URLs without executing scripts. Does not verify
              email headers or inspect file attachments.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
