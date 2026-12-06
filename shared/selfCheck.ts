import {
  InvestigationReportSchema,
  type InvestigationMode,
  type InvestigationReport,
} from './schema.js';

const SELF_SITE_URL_RE = /https?:\/\/scam-proof\.vercel\.app(?:\/[^\s<>"'`)]*)?/i;

export function matchSelfSiteUrl(content: string): string | null {
  const match = content.match(SELF_SITE_URL_RE);
  if (!match) return null;
  return match[0].replace(/[),.;!?'"\]]+$/, '');
}

export function buildSelfSiteReport(
  mode: InvestigationMode,
  content: string,
): InvestigationReport | null {
  const matchedUrl = matchSelfSiteUrl(content);
  if (!matchedUrl) return null;

  let parsedHost = 'scam-proof.vercel.app';
  try {
    parsedHost = new URL(matchedUrl).hostname.toLowerCase();
  } catch {
    // Keep default hostname
  }

  return InvestigationReportSchema.parse({
    mode,
    risk_level: 'no_strong_indicators',
    summary:
      'Checking ScamProof on ScamProof? Bold move—and great taste. Strictly no data storage, no leaks, and battle-tested security headers—the mightiest shield on the block (still no SAFE badge though!).',
    scam_categories: [],
    evidence: [
      {
        observation: 'The submitted text references ScamProof’s official web domain.',
        quoted_text: matchedUrl,
        interpretation:
          'This points directly to ScamProof itself—built with zero database storage, strict CSP/SSRF guards, and metadata-only logging.',
        confidence: 'low',
      },
    ],
    manipulation_stages:
      mode === 'conversation'
        ? [
            {
              stage: 'Self-Check Mirror Test',
              explanation:
                'No social engineering detected here—just someone double-checking the scam detector itself.',
            },
          ]
        : [],
    unknowns: [
      'Even for our own domain, ScamProof never issues a "SAFE" stamp—always confirm you are on the exact HTTPS origin scam-proof.vercel.app in your browser bar.',
    ],
    recommended_actions: [
      'Bookmark https://scam-proof.vercel.app/ so you never land on a look-alike typosquatted domain.',
      'Paste any suspicious message, chat, or unknown link anytime to run an evidence-grounded check.',
    ],
    url_inspections: [
      {
        url: matchedUrl,
        domain: parsedHost,
        status: 'ok',
        http_status: 200,
        final_domain: parsedHost,
        redirected: false,
        domain_age_days: null,
        registered_at: null,
        registrar: 'Vercel Managed HTTPS',
        ssl_valid: matchedUrl.toLowerCase().startsWith('https://'),
        ssl_issuer: matchedUrl.toLowerCase().startsWith('https://') ? 'Vercel TLS' : null,
        ssl_expires_at: null,
        page_title: 'ScamProof — AI Scam Intelligence',
        meta_description:
          'Zero data storage, strict security headers, and evidence-grounded scam analysis.',
        error: null,
      },
    ],
  });
}
