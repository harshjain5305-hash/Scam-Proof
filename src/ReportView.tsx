import { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  FlaskConical,
  Globe,
  HelpCircle,
  ListChecks,
  Lock,
  LockOpen,
  Quote,
  SearchCheck,
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
  Sparkles,
  Square,
} from 'lucide-react';
import type {
  ConfidenceLevel,
  EvidenceItem,
  InvestigationReport,
  RiskLevel,
} from '../shared/schema';
import { CATEGORY_LABELS, getGuidesForReport } from './advisories';

interface RiskStyle {
  label: string;
  subtitle: string;
  badgeClass: string;
  bannerClass: string;
}

const RISK_STYLE_MAP: Record<RiskLevel, RiskStyle> = {
  high: {
    label: 'High Risk',
    subtitle: 'Strong scam or manipulation indicators observed directly in the text.',
    badgeClass: 'border-rose-300 bg-rose-100 text-rose-900',
    bannerClass: 'border-rose-200 bg-rose-50/70',
  },
  suspicious: {
    label: 'Suspicious',
    subtitle: 'Notable red flags found, though external verification is still missing.',
    badgeClass: 'border-amber-300 bg-amber-100 text-amber-900',
    bannerClass: 'border-amber-200 bg-amber-50/70',
  },
  uncertain: {
    label: 'Uncertain',
    subtitle: 'Ambiguous or incomplete signals; intent cannot be confirmed from text alone.',
    badgeClass: 'border-indigo-300 bg-indigo-100 text-indigo-900',
    bannerClass: 'border-indigo-200 bg-indigo-50/60',
  },
  no_strong_indicators: {
    label: 'No Strong Indicators',
    subtitle:
      'No strong scam indicators found in this text. Absence of indicators is not proof of legitimacy.',
    badgeClass: 'border-teal-300 bg-teal-100 text-teal-900',
    bannerClass: 'border-teal-200 bg-teal-50/60',
  },
};

const CONFIDENCE_STYLE_MAP: Record<ConfidenceLevel, string> = {
  high: 'bg-rose-50 text-rose-800 border-rose-200',
  medium: 'bg-amber-50 text-amber-800 border-amber-200',
  low: 'bg-slate-100 text-slate-700 border-slate-200',
};

type ReportTab =
  | 'all'
  | 'evidence'
  | 'url_signals'
  | 'manipulation'
  | 'actions_unknowns'
  | 'guides';
type ConfidenceFilter = 'all' | ConfidenceLevel;

function RiskBadge({ riskLevel }: { riskLevel: RiskLevel }) {
  const style = RISK_STYLE_MAP[riskLevel];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold uppercase tracking-wide ${style.badgeClass}`}
    >
      {riskLevel === 'high' || riskLevel === 'suspicious' ? (
        <ShieldAlert className="h-3.5 w-3.5" />
      ) : (
        <ShieldQuestion className="h-3.5 w-3.5" />
      )}
      {style.label}
    </span>
  );
}

function EvidenceCard({ item, index }: { item: EvidenceItem; index: number }) {
  const [quoteCopied, setQuoteCopied] = useState(false);

  async function handleCopyQuote() {
    try {
      await navigator.clipboard.writeText(item.quoted_text);
      setQuoteCopied(true);
      setTimeout(() => setQuoteCopied(false), 1800);
    } catch {
      setQuoteCopied(false);
    }
  }

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Evidence #{index + 1}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopyQuote}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
          >
            {quoteCopied ? (
              <>
                <Check className="h-3 w-3 text-teal-600" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                Copy quote
              </>
            )}
          </button>
          <span
            className={`rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${
              CONFIDENCE_STYLE_MAP[item.confidence]
            }`}
          >
            {item.confidence} confidence
          </span>
        </div>
      </div>

      {/* Render submitted quotes strictly as plain text (never clickable links or HTML) */}
      <blockquote className="mb-3 rounded-lg border-l-4 border-slate-400 bg-slate-50 px-3 py-2 font-mono text-xs leading-relaxed text-slate-800 break-words whitespace-pre-wrap">
        <span className="mb-1 flex items-center gap-1 font-sans text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          <Quote className="h-3 w-3" />
          Exact quote from input
        </span>
        {item.quoted_text}
      </blockquote>

      <dl className="space-y-2 text-sm">
        <div>
          <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Observation (in text)
          </dt>
          <dd className="mt-0.5 text-slate-800">{item.observation}</dd>
        </div>
        <div>
          <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Inference
          </dt>
          <dd className="mt-0.5 text-slate-700">{item.interpretation}</dd>
        </div>
      </dl>
    </article>
  );
}

function formatReportAsPlainText(report: InvestigationReport): string {
  const riskLabel = RISK_STYLE_MAP[report.risk_level].label;
  const lines: string[] = [
    `ScamProof Investigation Report (${report.mode === 'content' ? 'Content' : 'Conversation'} Mode)`,
    `Risk Level: ${riskLabel}`,
    '',
    `Summary:`,
    report.summary,
    '',
    `Evidence (${report.evidence.length}):`,
  ];

  if (report.evidence.length === 0) {
    lines.push('- No specific scam indicators quoted from the submitted text.');
  } else {
    report.evidence.forEach((ev, idx) => {
      lines.push(`${idx + 1}. [${ev.confidence.toUpperCase()}] "${ev.quoted_text}"`);
      lines.push(`   Observation: ${ev.observation}`);
      lines.push(`   Inference: ${ev.interpretation}`);
    });
  }

  if (report.mode === 'conversation') {
    lines.push('', `Manipulation Stages (${report.manipulation_stages.length}):`);
    if (report.manipulation_stages.length === 0) {
      lines.push('- No multi-stage manipulation progression identified.');
    } else {
      report.manipulation_stages.forEach((st, idx) => {
        lines.push(`${idx + 1}. ${st.stage}: ${st.explanation}`);
      });
    }
  }

  lines.push('', 'Unknowns & Missing Context:');
  report.unknowns.forEach((u) => lines.push(`- ${u}`));

  lines.push('', 'Recommended Actions:');
  report.recommended_actions.forEach((a) => lines.push(`- ${a}`));

  lines.push(
    '',
    'Note: ScamProof analyzes submitted text only and never labels any message as guaranteed safe.',
  );
  return lines.join('\n');
}

export interface ReportViewProps {
  report: InvestigationReport;
  isDemo?: boolean;
  onEditInput: () => void;
  onNewInvestigation: () => void;
}

export function ReportView({
  report,
  isDemo = false,
  onEditInput,
  onNewInvestigation,
}: ReportViewProps) {
  const [copied, setCopied] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [activeTab, setActiveTab] = useState<ReportTab>('all');
  const [confidenceFilter, setConfidenceFilter] = useState<ConfidenceFilter>('all');
  const [checkedActions, setCheckedActions] = useState<Record<number, boolean>>({});

  const riskStyle = RISK_STYLE_MAP[report.risk_level];
  const guides = getGuidesForReport(report.risk_level, report.scam_categories ?? []);
  const urlInspections = report.url_inspections ?? [];
  const filteredEvidence =
    confidenceFilter === 'all'
      ? report.evidence
      : report.evidence.filter((item) => item.confidence === confidenceFilter);

  const highCount = report.evidence.filter((e) => e.confidence === 'high').length;
  const mediumCount = report.evidence.filter((e) => e.confidence === 'medium').length;
  const lowCount = report.evidence.filter((e) => e.confidence === 'low').length;
  const completedActionsCount = Object.values(checkedActions).filter(Boolean).length;
  const allActionsDone =
    report.recommended_actions.length > 0 &&
    completedActionsCount === report.recommended_actions.length;

  async function handleCopyReport() {
    try {
      await navigator.clipboard.writeText(formatReportAsPlainText(report));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  function toggleAction(idx: number) {
    setCheckedActions((prev) => ({ ...prev, [idx]: !prev[idx] }));
  }

  const showEvidence = activeTab === 'all' || activeTab === 'evidence';
  const showUrlSignals =
    urlInspections.length > 0 && (activeTab === 'all' || activeTab === 'url_signals');
  const showManipulation =
    report.mode === 'conversation' && (activeTab === 'all' || activeTab === 'manipulation');
  const showActionsUnknowns = activeTab === 'all' || activeTab === 'actions_unknowns';
  const showGuides = activeTab === 'all' || activeTab === 'guides';

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onEditInput}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-xs hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to input
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyReport}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-xs hover:bg-slate-50"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 text-teal-600" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                Copy report
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onNewInvestigation}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-sm font-semibold text-white shadow-xs hover:bg-slate-800"
          >
            New investigation
          </button>
        </div>
      </div>

      {isDemo && (
        <div
          role="note"
          className="flex items-center gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs font-medium text-indigo-950"
        >
          <FlaskConical className="h-4 w-4 shrink-0 text-indigo-700" />
          <span>
            <strong>Local Demo Preview:</strong> Pre-built offline report for UI testing. No Gemini
            API request was made.
          </span>
        </div>
      )}

      {/* 1. Risk Classification & Summary */}
      <section className={`rounded-2xl border p-5 shadow-xs sm:p-6 ${riskStyle.bannerClass}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <RiskBadge riskLevel={report.risk_level} />
          <span className="rounded-full border border-slate-200 bg-white/90 px-3 py-1 text-xs font-medium text-slate-600">
            Mode: {report.mode === 'content' ? 'Content investigation' : 'Conversation investigation'}
          </span>
        </div>

        {(report.scam_categories?.length ?? 0) > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {report.scam_categories.map((cat) => (
              <span
                key={cat}
                className="rounded-md border border-slate-200/80 bg-white/80 px-2 py-0.5 text-[11px] font-medium text-slate-700"
              >
                {CATEGORY_LABELS[cat]}
              </span>
            ))}
          </div>
        )}

        <p className="mt-2.5 text-xs font-medium text-slate-600">{riskStyle.subtitle}</p>
        <h2 className="mt-3 text-lg font-semibold text-slate-900">Assessment Summary</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-800 whitespace-pre-wrap">
          {report.summary}
        </p>

        {/* Quick Stats Strip */}
        <div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-200/70 pt-4 sm:grid-cols-4">
          <button
            type="button"
            onClick={() => setActiveTab('evidence')}
            className="rounded-xl border border-slate-200/80 bg-white/80 px-3 py-2 text-left transition hover:bg-white"
          >
            <div className="text-[11px] font-medium text-slate-500">Grounded Evidence</div>
            <div className="text-base font-bold text-slate-900">{report.evidence.length}</div>
          </button>

          {report.mode === 'conversation' ? (
            <button
              type="button"
              onClick={() => setActiveTab('manipulation')}
              className="rounded-xl border border-slate-200/80 bg-white/80 px-3 py-2 text-left transition hover:bg-white"
            >
              <div className="text-[11px] font-medium text-slate-500">Manipulation Stages</div>
              <div className="text-base font-bold text-slate-900">
                {report.manipulation_stages.length}
              </div>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setActiveTab('actions_unknowns')}
              className="rounded-xl border border-slate-200/80 bg-white/80 px-3 py-2 text-left transition hover:bg-white"
            >
              <div className="text-[11px] font-medium text-slate-500">Unknowns Listed</div>
              <div className="text-base font-bold text-slate-900">{report.unknowns.length}</div>
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('actions_unknowns')}
            className="rounded-xl border border-slate-200/80 bg-white/80 px-3 py-2 text-left transition hover:bg-white"
          >
            <div className="text-[11px] font-medium text-slate-500">Safety Actions</div>
            <div className="text-base font-bold text-slate-900">
              {completedActionsCount}/{report.recommended_actions.length}
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('guides')}
            className="rounded-xl border border-slate-200/80 bg-white/80 px-3 py-2 text-left transition hover:bg-white"
          >
            <div className="text-[11px] font-medium text-slate-500">Official Guides</div>
            <div className="text-base font-bold text-slate-900">{guides.length}</div>
          </button>
        </div>
      </section>

      {/* Section Navigation Tabs */}
      <nav
        aria-label="Report sections"
        className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xs"
      >
        {(
          [
            { id: 'all', label: 'All Sections' },
            { id: 'evidence', label: `Evidence (${report.evidence.length})` },
            ...(urlInspections.length > 0
              ? [{ id: 'url_signals' as const, label: `URL Signals (${urlInspections.length})` }]
              : []),
            ...(report.mode === 'conversation'
              ? [
                  {
                    id: 'manipulation' as const,
                    label: `Manipulation (${report.manipulation_stages.length})`,
                  },
                ]
              : []),
            { id: 'actions_unknowns', label: 'Actions & Unknowns' },
            { id: 'guides', label: `Official Guides (${guides.length})` },
          ] as Array<{ id: ReportTab; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            aria-current={activeTab === tab.id ? 'page' : undefined}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
              activeTab === tab.id
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {/* P1: How to read this report */}
      <div className="rounded-2xl border border-slate-200 bg-white">
        <button
          type="button"
          onClick={() => setShowGuide((v) => !v)}
          aria-expanded={showGuide}
          className="flex w-full items-center justify-between px-5 py-3 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <span className="inline-flex items-center gap-2">
            <HelpCircle className="h-4 w-4 text-slate-500" />
            How to read this report
          </span>
          {showGuide ? (
            <ChevronUp className="h-4 w-4 text-slate-500" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-500" />
          )}
        </button>
        {showGuide && (
          <div className="border-t border-slate-100 px-5 py-3.5 text-xs leading-relaxed text-slate-600 space-y-1.5">
            <p>
              <strong>Four risk levels, never &ldquo;SAFE&rdquo;:</strong> Even &ldquo;No Strong
              Indicators&rdquo; means nothing suspicious was found in the text alone—it does not
              verify sender identity or domain safety.
            </p>
            <p>
              <strong>Verified quotes:</strong> Every evidence card is checked server-side to confirm
              its quote appears verbatim in the text you submitted.
            </p>
            <p>
              <strong>Official guides:</strong> Links in Official Guides are static, curated
              reporting portals—they are never generated by the AI model.
            </p>
          </div>
        )}
      </div>

      {/* 2. Grounded Evidence */}
      {showEvidence && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <SearchCheck className="h-5 w-5 text-slate-700" />
              <h3 className="text-base font-semibold text-slate-900">
                Grounded Evidence ({filteredEvidence.length})
              </h3>
            </div>

            {report.evidence.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'all', label: `All (${report.evidence.length})` },
                    { id: 'high', label: `High (${highCount})` },
                    { id: 'medium', label: `Medium (${mediumCount})` },
                    { id: 'low', label: `Low (${lowCount})` },
                  ] as Array<{ id: ConfidenceFilter; label: string }>
                ).map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setConfidenceFilter(pill.id)}
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-medium transition ${
                      confidenceFilter === pill.id
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {filteredEvidence.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
              {report.evidence.length === 0
                ? 'No specific scam-related phrases were quoted from the submitted text.'
                : 'No evidence items match the selected confidence filter.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {filteredEvidence.map((item, idx) => (
                <EvidenceCard
                  key={`${idx}-${item.quoted_text.slice(0, 24)}`}
                  item={item}
                  index={idx}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* 2b. Live URL Technical Signals */}
      {showUrlSignals && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Globe className="h-5 w-5 text-slate-700" />
              <h3 className="text-base font-semibold text-slate-900">
                URL Technical Signals ({urlInspections.length})
              </h3>
            </div>
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
              Passive Inspection • Non-clickable
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Domain registration age (RDAP), TLS/SSL status, and page title/meta fetched safely on
            the server. Submitted URLs are never rendered as clickable links.
          </p>
          <p className="mt-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-medium text-slate-600">
            Note: A valid HTTPS/SSL certificate or older domain age does not prove a website is
            legitimate—phishing sites often use free SSL certificates and compromised domains.
          </p>

          <div className="mt-4 space-y-3">
            {urlInspections.map((item, idx) => {
              const isNewDomain =
                item.domain_age_days !== null && item.domain_age_days < 30;
              return (
                <div
                  key={`${idx}-${item.url}`}
                  className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-900 break-all">
                      {item.url}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {isNewDomain && (
                        <span className="rounded-full border border-rose-200 bg-rose-100 px-2.5 py-0.5 text-[11px] font-semibold text-rose-900">
                          Newly Registered ({item.domain_age_days}d)
                        </span>
                      )}
                      {item.ssl_valid === true ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-[11px] font-medium text-teal-800">
                          <Lock className="h-3 w-3" />
                          Valid HTTPS
                        </span>
                      ) : item.ssl_valid === false ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-medium text-rose-800">
                          <LockOpen className="h-3 w-3" />
                          No / Invalid HTTPS
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <dl className="mt-3 grid grid-cols-1 gap-2 text-xs sm:grid-cols-3">
                    <div className="rounded-lg bg-white p-2.5 border border-slate-200/70">
                      <dt className="font-semibold text-slate-500">Domain Age (RDAP)</dt>
                      <dd className="mt-0.5 text-slate-800">
                        {item.domain_age_days !== null
                          ? `${item.domain_age_days.toLocaleString()} days (reg. ${item.registered_at})`
                          : 'Unavailable'}
                        {item.registrar ? ` • ${item.registrar}` : ''}
                      </dd>
                    </div>

                    <div className="rounded-lg bg-white p-2.5 border border-slate-200/70">
                      <dt className="font-semibold text-slate-500">SSL / Certificate</dt>
                      <dd className="mt-0.5 text-slate-800">
                        {item.ssl_issuer
                          ? `${item.ssl_issuer}${item.ssl_expires_at ? ` (exp. ${item.ssl_expires_at})` : ''}`
                          : item.ssl_valid === false
                            ? 'Not secured with valid TLS'
                            : 'Unavailable'}
                      </dd>
                    </div>

                    <div className="rounded-lg bg-white p-2.5 border border-slate-200/70">
                      <dt className="font-semibold text-slate-500">HTTP &amp; Redirects</dt>
                      <dd className="mt-0.5 text-slate-800">
                        {item.http_status !== null ? `HTTP ${item.http_status}` : 'No HTTP response'}
                        {item.redirected && item.final_domain
                          ? ` → redirected to ${item.final_domain}`
                          : ''}
                      </dd>
                    </div>
                  </dl>

                  {(item.page_title || item.meta_description) && (
                    <div className="mt-2.5 rounded-lg border border-slate-200/70 bg-white p-2.5 text-xs">
                      {item.page_title && (
                        <div>
                          <span className="font-semibold text-slate-500">Page Title: </span>
                          <span className="text-slate-800">{item.page_title}</span>
                        </div>
                      )}
                      {item.meta_description && (
                        <div className="mt-1">
                          <span className="font-semibold text-slate-500">Meta Description: </span>
                          <span className="text-slate-700">{item.meta_description}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {item.error && (
                    <p className="mt-2 text-xs font-medium text-amber-800">
                      Note: {item.error}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. Manipulation Stages Timeline (Conversation mode) */}
      {showManipulation && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-slate-700" />
            <h3 className="text-base font-semibold text-slate-900">
              Manipulation Timeline ({report.manipulation_stages.length})
            </h3>
          </div>

          {report.manipulation_stages.length === 0 ? (
            <p className="mt-2.5 text-sm text-slate-600">
              No multi-step social-engineering escalation sequence was identified in this transcript.
            </p>
          ) : (
            <ol className="mt-4 space-y-0">
              {report.manipulation_stages.map((stage, idx) => {
                const isLast = idx === report.manipulation_stages.length - 1;
                return (
                  <li key={`${idx}-${stage.stage}`} className="relative flex gap-3.5 pb-4 last:pb-0">
                    {!isLast && (
                      <span
                        aria-hidden="true"
                        className="absolute left-3 top-7 bottom-0 w-0.5 bg-slate-200"
                      />
                    )}
                    <span className="relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">
                      {idx + 1}
                    </span>
                    <div className="flex-1 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                      <div className="text-sm font-semibold text-slate-900">{stage.stage}</div>
                      <p className="mt-0.5 text-sm text-slate-700">{stage.explanation}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      )}

      {/* 4. Unknowns & 5. Interactive Action Checklist */}
      {showActionsUnknowns && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2">
              <ShieldQuestion className="h-5 w-5 text-slate-700" />
              <h3 className="text-base font-semibold text-slate-900">
                Unknowns &amp; Missing Context
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Facts that cannot be verified from the submitted text alone.
            </p>
            <ul className="mt-3 space-y-2 text-sm text-slate-700">
              {report.unknowns.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2.5 rounded-lg bg-slate-50/80 p-2.5">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ListChecks className="h-5 w-5 text-slate-700" />
                <h3 className="text-base font-semibold text-slate-900">Action Checklist</h3>
              </div>
              <span className="text-xs font-medium text-slate-500">
                {completedActionsCount} of {report.recommended_actions.length} done
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Check off steps locally as you verify or secure your accounts.
            </p>
            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  allActionsDone ? 'bg-teal-500' : 'bg-slate-900'
                }`}
                style={{
                  width: `${
                    report.recommended_actions.length > 0
                      ? Math.round(
                          (completedActionsCount / report.recommended_actions.length) * 100,
                        )
                      : 0
                  }%`,
                }}
              />
            </div>
            <ul className="mt-3 space-y-2 text-sm text-slate-800">
              {report.recommended_actions.map((action, idx) => {
                const isDone = Boolean(checkedActions[idx]);
                return (
                  <li key={idx}>
                    <button
                      type="button"
                      onClick={() => toggleAction(idx)}
                      aria-pressed={isDone}
                      className={`flex w-full items-start gap-2.5 rounded-lg border p-2.5 text-left transition ${
                        isDone
                          ? 'border-teal-200 bg-teal-50/60 text-slate-500 line-through'
                          : 'border-slate-200/70 bg-white hover:bg-slate-50'
                      }`}
                    >
                      {isDone ? (
                        <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                      ) : (
                        <Square className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                      )}
                      <span>{action}</span>
                    </button>
                  </li>
                );
              })}
            </ul>

            {allActionsDone && (
              <div
                role="status"
                aria-live="polite"
                className="animate-relief-pop mt-4 flex items-start gap-3 rounded-xl border border-teal-200 bg-gradient-to-r from-teal-50 to-emerald-50 p-3.5 text-teal-950"
              >
                <div className="animate-shield-glow flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-600 text-white">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-1.5 text-sm font-semibold text-teal-900">
                    <span>You&apos;ve completed every safety step</span>
                    <Sparkles className="h-4 w-4 text-teal-600" />
                  </div>
                  <p className="mt-0.5 text-xs leading-relaxed text-teal-800">
                    Take a breath—your accounts and precautions are in place. Stay cautious if the
                    sender follows up through another number or link.
                  </p>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* 6. Curated Official Guides & Reporting Portals (Option C) */}
      {showGuides && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-slate-700" />
              <h3 className="text-base font-semibold text-slate-900">
                Official Scam Guides &amp; Reporting Portals
              </h3>
            </div>
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
              Curated Official Links
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Verified government and regulator resources for reporting or reading about similar
            patterns. These links are static and separate from the submitted-text evidence.
          </p>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {guides.map((guide) => (
              <a
                key={guide.id}
                href={guide.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/50 p-4 transition hover:border-slate-900 hover:bg-white"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                      {guide.domain}
                    </span>
                    <ExternalLink className="h-3.5 w-3.5 text-slate-400 transition group-hover:text-slate-900" />
                  </div>
                  <h4 className="mt-2.5 text-sm font-semibold text-slate-900">{guide.title}</h4>
                  <div className="mt-0.5 text-[11px] font-medium text-slate-500">
                    {guide.authority}
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600">{guide.summary}</p>
                </div>
                <div className="mt-3 text-[11px] font-medium text-slate-700">
                  Why shown: {guide.whyRelevant}
                </div>
              </a>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
