import { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Chrome,
  Download,
  EyeOff,
  FileSearch,
  Globe,
  HelpCircle,
  Lock,
  Shield,
  ShieldCheck,
  ShieldQuestion,
  Trash2,
} from 'lucide-react';

export function ExtensionDownloadSection() {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-7">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white">
            <Chrome className="h-6 w-6" />
          </div>
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-800">
              Extra Plus Feature
            </div>
            <h2 className="mt-1.5 text-lg font-bold text-slate-900">
              ScamProof Chrome Extension
            </h2>
            <p className="mt-0.5 text-sm text-slate-600">
              Right-click any suspicious text on a webpage or check your active tab URL in one
              click.
            </p>
          </div>
        </div>

        <a
          href="/scamproof-extension.zip"
          download="scamproof-extension.zip"
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-400"
        >
          <Download className="h-4 w-4" />
          Download Extension (.zip)
        </a>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Step-by-step Install (Load) Guide */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <CheckCircle2 className="h-4 w-4 text-teal-600" />
            How to Install in Chrome (2 minutes)
          </div>
          <ol className="mt-3 space-y-2 text-xs leading-relaxed text-slate-700 list-decimal list-inside">
            <li>
              Click <strong>Download Extension (.zip)</strong> above and save the file to your
              computer.
            </li>
            <li>
              <strong>Unzip the file:</strong> Right-click{' '}
              <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] border border-slate-200">
                scamproof-extension.zip
              </code>{' '}
              and choose <strong>Extract All...</strong> (Windows) or double-click it (Mac) so you
              have a normal folder.
            </li>
            <li>
              Open Google Chrome, type{' '}
              <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] border border-slate-200">
                chrome://extensions
              </code>{' '}
              in the address bar, and press <strong>Enter</strong>.
            </li>
            <li>
              In the top-right corner, turn ON the <strong>Developer mode</strong> switch.
            </li>
            <li>
              Click <strong>Load unpacked</strong> (top-left) and select the extracted{' '}
              <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] border border-slate-200">
                scamproof-extension
              </code>{' '}
              folder.
            </li>
            <li>
              Pin <strong>ScamProof</strong> from the puzzle-piece icon in Chrome&apos;s toolbar. It
              connects to{' '}
              <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] border border-slate-200">
                https://scam-proof.vercel.app
              </code>{' '}
              automatically (for local dev, click <strong>API URL</strong> in the popup and enter{' '}
              <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] border border-slate-200">
                http://localhost:5173
              </code>
              ).
            </li>
          </ol>
        </div>

        {/* Step-by-step Remove (Unload) Guide */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Trash2 className="h-4 w-4 text-slate-600" />
            How to Remove / Unload Anytime
          </div>
          <ol className="mt-3 space-y-2 text-xs leading-relaxed text-slate-700 list-decimal list-inside">
            <li>
              Open Chrome and go to{' '}
              <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] border border-slate-200">
                chrome://extensions
              </code>
              .
            </li>
            <li>
              Find the <strong>ScamProof — AI Scam Intelligence</strong> card.
            </li>
            <li>
              To pause it temporarily, turn OFF the blue toggle switch on the card.
            </li>
            <li>
              To completely remove (unload) it from Chrome, click <strong>Remove</strong> and
              confirm. You can then delete the unzipped folder from your computer.
            </li>
          </ol>
          <p className="mt-3 rounded-lg border border-slate-200 bg-white p-2.5 text-[11px] text-slate-600">
            <strong>Tip:</strong> Chrome only shows unpacked extensions while Developer mode is
            enabled—turning Developer mode off does not delete your data, and removing the extension
            clears its local settings immediately.
          </p>
        </div>
      </div>
    </section>
  );
}

export function AboutPage({
  onBack,
  onStartInvestigating,
  onOpenPrivacy,
}: {
  onBack: () => void;
  onStartInvestigating: () => void;
  onOpenPrivacy: () => void;
}) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-xs hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to overview
        </button>

        <button
          type="button"
          onClick={onStartInvestigating}
          className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-slate-800"
        >
          Open Workspace
        </button>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700">
          <Shield className="h-3.5 w-3.5" />
          About ScamProof
        </div>
        <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Evidence-first scam intelligence built on honesty and verification
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          ScamProof helps people evaluate suspicious SMS messages, emails, job offers, WhatsApp
          chats, and links without hype or guesswork. Instead of giving a black-box verdict, every
          report separates what is literally visible in the text from what is inferred, verifies
          every quote against your input, and highlights what still cannot be proven.
        </p>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <FileSearch className="h-5 w-5 text-slate-800" />
            <h3 className="mt-2.5 text-sm font-semibold text-slate-900">Two Investigation Modes</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Analyze a single message/offer in <strong>Content mode</strong>, or inspect multi-turn
              trust-building and urgency escalation in <strong>Conversation mode</strong>.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <ShieldCheck className="h-5 w-5 text-slate-800" />
            <h3 className="mt-2.5 text-sm font-semibold text-slate-900">Never Labeled &ldquo;SAFE&rdquo;</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              We use four risk levels—High, Suspicious, Uncertain, and No Strong Indicators. Not
              finding red flags in text never proves a sender is legitimate.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <Globe className="h-5 w-5 text-slate-800" />
            <h3 className="mt-2.5 text-sm font-semibold text-slate-900">Multilingual &amp; URL Checks</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Supports English, Hindi, Marathi, and Hinglish while keeping quotes in original script,
              plus passive RDAP domain age and SSL checks on pasted links.
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3 text-xs text-slate-500">
          <span>Questions about how your text is handled?</span>
          <button
            type="button"
            onClick={onOpenPrivacy}
            className="font-semibold text-slate-900 underline underline-offset-2 hover:text-slate-700"
          >
            Read our Privacy Policy
          </button>
        </div>
      </section>

      <ExtensionDownloadSection />
    </div>
  );
}

export function PrivacyPolicyPage({ onBack }: { onBack: () => void }) {
  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-xs hover:bg-slate-50"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to overview
      </button>

      <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8 space-y-6">
        <div className="border-b border-slate-200 pb-4">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700">
            <Lock className="h-3.5 w-3.5" />
            Privacy Policy
          </div>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            How ScamProof handles your text and privacy
          </h1>
          <p className="mt-1 text-xs text-slate-500">Last updated: December 6, 2026</p>
        </div>

        <section className="space-y-2">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <EyeOff className="h-4 w-4 text-slate-700" />
            1. No Accounts &amp; No Message Storage
          </h2>
          <p className="text-sm leading-relaxed text-slate-600">
            ScamProof does not require sign-in, has no database, and does not save your submitted
            messages, conversation transcripts, or generated reports. Once your report is returned to
            your browser, the server discards the request payload. All API responses set{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">
              Cache-Control: no-store
            </code>
            .
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold text-slate-900">
            2. Third-Party AI Processing (Google Gemini API)
          </h2>
          <p className="text-sm leading-relaxed text-slate-600">
            When you submit an investigation (outside of Local Demo Mode), the text you paste is
            transmitted securely from our backend server to Google&apos;s Gemini API for analysis.
            Under Google&apos;s free-tier Gemini API terms, inputs may be used by Google to improve
            its products and services. <strong>Please remove passwords, OTPs, full bank/card
            numbers, Aadhaar/PAN/government IDs, or private home addresses before submitting.</strong>
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold text-slate-900">
            3. Passive URL Inspection
          </h2>
          <p className="text-sm leading-relaxed text-slate-600">
            If your submitted text contains up to two{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">http://</code> or{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">https://</code>{' '}
            links, our server performs a bounded, passive technical check (RDAP domain registration
            lookup, TLS certificate check, and up to 64 KB HTML title/description fetch) behind
            SSRF private-network blocks. No JavaScript is executed, and links are never rendered as
            clickable in your report.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold text-slate-900">
            4. Server Logs &amp; Rate Limiting
          </h2>
          <p className="text-sm leading-relaxed text-slate-600">
            Server logs record non-content operational metadata only: investigation mode, character
            count, response latency, HTTP status code, and error code. Submitted text, prompts, and
            AI responses are never written to logs. Client IP addresses (from{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">
              x-forwarded-for
            </code>
            ) are held transiently in memory for short-window rate limiting (up to 15 requests per
            minute).
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold text-slate-900">
            5. Chrome Extension Data Handling
          </h2>
          <p className="text-sm leading-relaxed text-slate-600">
            If you install the optional ScamProof Chrome Extension, it stores only your configured
            API base URL in{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">
              chrome.storage.local
            </code>{' '}
            and temporarily holds right-clicked highlighted text in{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">
              chrome.storage.session
            </code>{' '}
            until the popup loads it. It never tracks your browsing history or runs background
            scrapers.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold text-slate-900">
            6. Limitation of Scope
          </h2>
          <p className="text-sm leading-relaxed text-slate-600">
            ScamProof provides informational risk indicators only and does not guarantee authenticity
            or safety. Always verify financial, banking, or urgent requests through an independent
            official channel.
          </p>
        </section>
      </article>
    </div>
  );
}

interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'no-safe-label',
    question: 'Why does ScamProof never label any message as "SAFE"?',
    answer:
      'Absence of red flags in a short text never proves a sender is legitimate—a polite or realistic message can still come from an impersonator. ScamProof uses four risk levels (High Risk, Suspicious, Uncertain, and No Strong Indicators) and always lists what cannot be verified from text alone.',
  },
  {
    id: 'grounded-quotes',
    question: 'Are the evidence quotes verified or can the AI make them up?',
    answer:
      'Every evidence item goes through a server-side grounding check that verifies the quoted phrase appears verbatim in your submitted text. Unverified quotes are dropped automatically, and contradictory or ungrounded reports are rejected rather than shown.',
  },
  {
    id: 'privacy-storage',
    question: 'Does ScamProof store my messages, chats, or reports?',
    answer:
      'No. ScamProof has no database and never stores or logs submitted content, prompts, or reports. However, live analyses send your text to Google’s Gemini API (free-tier inputs may be used by Google to improve its services), so remove passwords, PINs, OTPs, or private ID numbers before pasting.',
  },
  {
    id: 'url-safety',
    question: 'Is it safe to paste suspicious links into ScamProof?',
    answer:
      'Yes. Links inside your submission are never rendered as clickable links in the report. When a message includes up to two HTTP/HTTPS URLs, our server runs a passive check (domain age via RDAP, SSL status, and page title/meta up to 64 KB) behind strict private-network protections without executing scripts.',
  },
  {
    id: 'modes-difference',
    question: 'When should I use Content mode vs. Conversation mode?',
    answer:
      'Use Content mode for a single SMS, email, job offer, or standalone link. Use Conversation mode for multi-message chat transcripts (such as WhatsApp or Telegram chats) so ScamProof can trace trust-building, channel switching, and urgency escalation stages.',
  },
  {
    id: 'languages',
    question: 'Which languages does ScamProof support?',
    answer:
      'ScamProof works with English, Hindi, Marathi, and Hinglish (mixed Hindi-English). Findings and explanations adapt to your input language while keeping quoted evidence verbatim in the original script.',
  },
  {
    id: 'rate-limit',
    question: 'Why do I sometimes see a rate limit or wait countdown?',
    answer:
      'To protect the shared free-tier AI quota (15 requests per minute) from spam or accidental rapid clicks, ScamProof enforces a short 3-second cooldown between checks, per-minute/hourly limits, and duplicate-submission throttling.',
  },
  {
    id: 'extension-help',
    question: 'How do I install or remove (unload) the Chrome Extension?',
    answer:
      'Download the extension .zip from the About & Extension page, unzip it, open chrome://extensions, turn on Developer mode, and click Load unpacked to select the folder. You can pause or completely remove (unload) it anytime from that same chrome://extensions page.',
  },
];

export function FaqSection() {
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <section
      aria-labelledby="faq-heading"
      className="mx-auto w-full max-w-4xl px-4 pb-8 pt-2 sm:px-6"
    >
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-7">
        <div className="flex items-center gap-2">
          <HelpCircle className="h-5 w-5 text-slate-700" />
          <h2 id="faq-heading" className="text-lg font-bold text-slate-900">
            Frequently Asked Questions
          </h2>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          Common questions about how ScamProof evaluates messages, protects your privacy, and handles
          links.
        </p>

        <div className="mt-4 divide-y divide-slate-200/80 border-t border-slate-200/80">
          {FAQ_ITEMS.map((item) => {
            const isOpen = openId === item.id;
            return (
              <div key={item.id} className="py-1">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenId(isOpen ? null : item.id)}
                  className="flex w-full items-center justify-between gap-3 py-3 text-left text-sm font-semibold text-slate-800 hover:text-slate-950 focus:outline-none"
                >
                  <span>{item.question}</span>
                  {isOpen ? (
                    <ChevronUp className="h-4 w-4 shrink-0 text-slate-500" />
                  ) : (
                    <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
                  )}
                </button>
                {isOpen && (
                  <p className="pb-3 pr-6 text-xs leading-relaxed text-slate-600">{item.answer}</p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function NotFoundPage({
  pathname,
  onGoHome,
  onGoWorkspace,
}: {
  pathname: string;
  onGoHome: () => void;
  onGoWorkspace: () => void;
}) {
  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm sm:p-12">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-700">
        <ShieldQuestion className="h-7 w-7" />
      </div>
      <div className="mt-4 inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-3 py-1 font-mono text-xs font-semibold text-slate-600">
        404 • Page Not Found
      </div>
      <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
        We couldn&apos;t find that page
      </h1>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-600">
        The address{' '}
        <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800 break-all">
          {pathname || '/'}
        </code>{' '}
        does not exist on ScamProof.
      </p>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={onGoHome}
          className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800"
        >
          Go to Overview
        </button>
        <button
          type="button"
          onClick={onGoWorkspace}
          className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 shadow-xs transition hover:bg-slate-50"
        >
          Open Workspace
        </button>
      </div>
    </section>
  );
}
