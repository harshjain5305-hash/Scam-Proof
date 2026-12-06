import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Chrome,
  Download,
  FileSearch,
  MessageSquareWarning,
  Shield,
  ShieldCheck,
} from 'lucide-react';
import {
  MAX_CONTENT_LENGTH,
  MIN_CONTENT_LENGTH,
  type InvestigationMode,
  type InvestigationReport,
} from '../shared/schema';
import { analyzeSubmission } from './api';
import { getDemoReport } from './demoData';
import { AboutPage, FaqSection, NotFoundPage, PrivacyPolicyPage } from './InfoPages';
import { InputPanel } from './InputPanel';
import { ReportView } from './ReportView';
import { buildSelfSiteReport } from '../shared/selfCheck';

type AppView = 'landing' | 'workspace' | 'report' | 'about' | 'privacy' | 'not_found';

function viewFromPathname(pathname: string): AppView {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/' || clean === '/index.html') return 'landing';
  if (clean === '/investigate') return 'workspace';
  if (clean === '/about') return 'about';
  if (clean === '/privacy') return 'privacy';
  return 'not_found';
}

function pathForView(view: AppView): string | null {
  switch (view) {
    case 'landing':
      return '/';
    case 'workspace':
    case 'report':
      return '/investigate';
    case 'about':
      return '/about';
    case 'privacy':
      return '/privacy';
    default:
      return null;
  }
}

export default function App() {
  const [pathname, setPathname] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/',
  );
  const [view, setView] = useState<AppView>(() =>
    typeof window !== 'undefined' ? viewFromPathname(window.location.pathname) : 'landing',
  );
  const [mode, setMode] = useState<InvestigationMode>('content');
  const [content, setContent] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [isSlowConnection, setIsSlowConnection] = useState(false);
  const [canRetry, setCanRetry] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [isRateLimited, setIsRateLimited] = useState(false);
  const [demoMode, setDemoMode] = useState(false);
  const [isDemoReport, setIsDemoReport] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [validationMessage, setValidationMessage] = useState<string | null>(null);
  const [report, setReport] = useState<InvestigationReport | null>(null);

  const submittingRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  function navigate(nextView: AppView) {
    setView(nextView);
    if (typeof window !== 'undefined') {
      const targetPath = pathForView(nextView);
      if (targetPath && window.location.pathname !== targetPath) {
        window.history.pushState({ view: nextView }, '', targetPath);
        setPathname(targetPath);
      }
    }
  }

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      const nextPath = window.location.pathname;
      setPathname(nextPath);
      setView(viewFromPathname(nextPath));
    };
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!isLoading) {
      setIsSlowConnection(false);
      return;
    }
    const slowTimer = setTimeout(() => {
      setIsSlowConnection(true);
    }, 10_000);
    return () => clearTimeout(slowTimer);
  }, [isLoading]);

  useEffect(() => {
    if (cooldownSeconds <= 0) {
      if (isRateLimited) setIsRateLimited(false);
      return;
    }
    const timer = setTimeout(() => {
      setCooldownSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [cooldownSeconds, isRateLimited]);

  function startMode(selectedMode: InvestigationMode) {
    setMode(selectedMode);
    setErrorMessage(null);
    setValidationMessage(null);
    setCanRetry(false);
    navigate('workspace');
  }

  function handleCancelRequest() {
    abortControllerRef.current?.abort();
  }

  async function handleSubmit() {
    if (submittingRef.current || isLoading || (!demoMode && cooldownSeconds > 0)) return;

    const trimmed = content.trim();
    if (trimmed.length < MIN_CONTENT_LENGTH) {
      setValidationMessage(
        `Add more context — please enter at least ${MIN_CONTENT_LENGTH} non-whitespace characters.`,
      );
      return;
    }

    if (content.length > MAX_CONTENT_LENGTH) {
      setValidationMessage(
        `Input exceeds the ${MAX_CONTENT_LENGTH.toLocaleString()} character limit.`,
      );
      return;
    }

    setValidationMessage(null);
    setErrorMessage(null);
    setIsRateLimited(false);
    setCanRetry(false);

    const selfSiteReport = buildSelfSiteReport(mode, content);
    if (selfSiteReport) {
      setIsDemoReport(false);
      setReport(selfSiteReport);
      navigate('report');
      return;
    }

    if (import.meta.env.DEV && demoMode) {
      setReport(getDemoReport(mode, content));
      setIsDemoReport(true);
      navigate('report');
      return;
    }

    if (!isOnline) {
      setCanRetry(true);
      setErrorMessage('You appear to be offline. Reconnect to the internet and try again.');
      return;
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsLoading(true);
    submittingRef.current = true;

    try {
      const result = await analyzeSubmission(mode, content, controller.signal);
      if (!result.ok) {
        if (result.error === 'rate_limited') {
          setIsRateLimited(true);
          setCooldownSeconds(result.retryAfterSeconds ?? 15);
        }
        setCanRetry(Boolean(result.retryable));
        setErrorMessage(result.message);
        return;
      }

      setCooldownSeconds(3);
      setIsDemoReport(false);
      setReport(result.report);
      navigate('report');
    } finally {
      abortControllerRef.current = null;
      submittingRef.current = false;
      setIsLoading(false);
    }
  }

  function handleNewInvestigation() {
    setReport(null);
    setIsDemoReport(false);
    setContent('');
    setErrorMessage(null);
    setValidationMessage(null);
    setCanRetry(false);
    navigate('workspace');
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={() => navigate('landing')}
            className="flex items-center gap-2.5 text-left focus:outline-none"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <div className="text-base font-bold tracking-tight text-slate-900">ScamProof</div>
              <div className="text-[11px] font-medium text-slate-500">AI Scam Intelligence</div>
            </div>
          </button>

          <nav className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {view !== 'landing' && (
              <button
                type="button"
                onClick={() => navigate('landing')}
                className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              >
                Overview
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('about')}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                view === 'about'
                  ? 'bg-slate-100 font-semibold text-slate-900'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              About &amp; Extension
            </button>
            <button
              type="button"
              onClick={() => navigate('privacy')}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                view === 'privacy'
                  ? 'bg-slate-100 font-semibold text-slate-900'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              Privacy
            </button>
            <button
              type="button"
              onClick={() => {
                setErrorMessage(null);
                navigate('workspace');
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                view === 'workspace'
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
              }`}
            >
              Investigate
            </button>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:px-6 sm:py-10">
        {view === 'landing' && (
          <div className="space-y-8">
            <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700">
                <ShieldCheck className="h-3.5 w-3.5 text-slate-700" />
                Evidence-grounded scam &amp; manipulation analysis
              </div>

              <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
                Verify suspicious messages with quotes, uncertainty, and zero guesswork.
              </h1>
              <p className="mt-3 max-w-2xl text-base leading-relaxed text-slate-600">
                Paste a suspicious message, offer, or multi-turn chat transcript. ScamProof inspects
                the text for manipulation tactics, verifies every quote against your input, and
                explicitly reports what remains unknown.
              </p>

              <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => startMode('content')}
                  className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/70 p-5 text-left transition hover:border-slate-900 hover:bg-white hover:shadow-sm"
                >
                  <div>
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white">
                      <FileSearch className="h-5 w-5" />
                    </div>
                    <h2 className="mt-4 text-base font-semibold text-slate-900">
                      Content investigation
                    </h2>
                    <p className="mt-1 text-sm text-slate-600">
                      Check a single SMS, email, job offer, payment request, or pasted URL string.
                    </p>
                  </div>
                  <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    Start content check
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => startMode('conversation')}
                  className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/70 p-5 text-left transition hover:border-slate-900 hover:bg-white hover:shadow-sm"
                >
                  <div>
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white">
                      <MessageSquareWarning className="h-5 w-5" />
                    </div>
                    <h2 className="mt-4 text-base font-semibold text-slate-900">
                      Conversation investigation
                    </h2>
                    <p className="mt-1 text-sm text-slate-600">
                      Analyze multi-message chat transcripts to uncover trust-building and
                      escalation stages.
                    </p>
                  </div>
                  <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    Start conversation check
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </button>
              </div>
            </section>

            <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <h3 className="text-sm font-semibold text-slate-900">Verified Quotes Only</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  Every finding must quote exact text from your submission. Server-side grounding
                  rejects fabricated quotes before rendering.
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <h3 className="text-sm font-semibold text-slate-900">No &ldquo;SAFE&rdquo; Label</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  Absence of red flags in text never proves legitimacy. Unknowns and missing context
                  are always reported first-class.
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <h3 className="text-sm font-semibold text-slate-900">
                  No Storage • Third-Party AI Notice
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  ScamProof stores nothing in a database, though live text is processed by
                  Google&apos;s Gemini API (avoid pasting passwords/IDs). URLs stay non-clickable.
                </p>
              </div>
            </section>

            {/* Chrome Extension Download Callout */}
            <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:p-6">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white">
                  <Chrome className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Prefer checking messages right inside any webpage?
                  </h2>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                    Download our tiny Chrome Extension (.zip) with step-by-step install and removal
                    instructions for any user.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <a
                  href="/scamproof-extension.zip"
                  download="scamproof-extension.zip"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download Extension
                </a>
                <button
                  type="button"
                  onClick={() => navigate('about')}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Setup &amp; Unload Guide
                </button>
              </div>
            </section>
          </div>
        )}

        {view === 'workspace' && (
          <div className="space-y-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Investigation Workspace
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Choose a mode and paste the message or conversation you want to inspect.
              </p>
            </div>
            <InputPanel
              mode={mode}
              content={content}
              isLoading={isLoading}
              isOnline={isOnline}
              isSlowConnection={isSlowConnection}
              canRetry={canRetry}
              cooldownSeconds={cooldownSeconds}
              isRateLimited={isRateLimited}
              demoMode={demoMode}
              errorMessage={errorMessage}
              validationMessage={validationMessage}
              onModeChange={(nextMode) => {
                setMode(nextMode);
                setValidationMessage(null);
              }}
              onContentChange={(nextContent) => {
                setContent(nextContent);
                if (validationMessage) setValidationMessage(null);
              }}
              onToggleDemoMode={(enabled) => {
                setDemoMode(enabled);
                setErrorMessage(null);
                setCanRetry(false);
              }}
              onSubmit={handleSubmit}
              onCancelRequest={handleCancelRequest}
              onClearError={() => {
                setErrorMessage(null);
                setIsRateLimited(false);
                setCanRetry(false);
              }}
            />
          </div>
        )}

        {view === 'report' && report && (
          <ReportView
            report={report}
            isDemo={isDemoReport}
            onEditInput={() => navigate('workspace')}
            onNewInvestigation={handleNewInvestigation}
          />
        )}

        {view === 'about' && (
          <AboutPage
            onBack={() => navigate('landing')}
            onStartInvestigating={() => navigate('workspace')}
            onOpenPrivacy={() => navigate('privacy')}
          />
        )}

        {view === 'privacy' && <PrivacyPolicyPage onBack={() => navigate('landing')} />}

        {view === 'not_found' && (
          <NotFoundPage
            pathname={pathname}
            onGoHome={() => navigate('landing')}
            onGoWorkspace={() => navigate('workspace')}
          />
        )}
      </main>

      {view !== 'not_found' && <FaqSection />}

      <footer className="border-t border-slate-200 bg-white py-4">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 text-xs text-slate-500 sm:px-6">
          <span>
            ScamProof — No database storage • Live text is processed via Google Gemini API
          </span>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => navigate('about')}
              className="font-medium text-slate-600 hover:text-slate-900 hover:underline"
            >
              About &amp; Extension
            </button>
            <button
              type="button"
              onClick={() => navigate('privacy')}
              className="font-medium text-slate-600 hover:text-slate-900 hover:underline"
            >
              Privacy Policy
            </button>
            <a
              href="/scamproof-extension.zip"
              download="scamproof-extension.zip"
              className="font-medium text-slate-700 hover:text-slate-900 hover:underline"
            >
              Download Extension (.zip)
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
