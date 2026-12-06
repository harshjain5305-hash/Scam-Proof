import type { RiskLevel, ScamCategory } from '../shared/schema';

export interface OfficialGuide {
  id: string;
  title: string;
  authority: string;
  domain: string;
  url: string;
  summary: string;
  whyRelevant: string;
}

const GUIDE_CATALOG: Record<string, OfficialGuide> = {
  cybercrime_portal: {
    id: 'cybercrime_portal',
    title: 'National Cyber Crime Reporting Portal (Helpline 1930)',
    authority: 'Ministry of Home Affairs, Govt. of India',
    domain: 'cybercrime.gov.in',
    url: 'https://cybercrime.gov.in',
    summary:
      'Official portal to report financial cyber fraud, UPI/bank scams, impersonation, and online harassment. Call 1930 immediately if money was transferred.',
    whyRelevant: 'Primary official channel for reporting suspected cyber fraud or financial loss.',
  },
  sanchar_saathi: {
    id: 'sanchar_saathi',
    title: 'Chakshu — Report Suspected Fraud Communications',
    authority: 'Department of Telecommunications (DoT)',
    domain: 'sancharsaathi.gov.in',
    url: 'https://sancharsaathi.gov.in',
    summary:
      'Report suspicious SMS, calls, or WhatsApp messages involving KYC updates, bank impersonation, or fake utility disconnection threats.',
    whyRelevant: 'Designed for reporting fraudulent SMS, calls, and messaging-app lures.',
  },
  rbi_sachet: {
    id: 'rbi_sachet',
    title: 'RBI Sachet — Unauthorized Schemes & Financial Fraud Alerts',
    authority: 'Reserve Bank of India',
    domain: 'sachet.rbi.org.in',
    url: 'https://sachet.rbi.org.in',
    summary:
      'Verify registered entities and report unauthorized deposit-taking, fake investment platforms, or guaranteed-return schemes.',
    whyRelevant: 'Helps verify financial entities and report advance-fee or investment scams.',
  },
  ftc_scams: {
    id: 'ftc_scams',
    title: 'FTC Consumer Advice — Common Scam Playbooks',
    authority: 'U.S. Federal Trade Commission',
    domain: 'consumer.ftc.gov',
    url: 'https://consumer.ftc.gov/scams',
    summary:
      'Clear breakdowns of fake job/task scams, prize/lottery scams, tech-support remote-access scams, and impersonation tactics.',
    whyRelevant: 'Provides step-by-step recovery and recognition guides for common scam patterns.',
  },
};

const CATEGORY_TO_GUIDE_IDS: Record<ScamCategory, string[]> = {
  otp_credential: ['cybercrime_portal', 'sanchar_saathi', 'ftc_scams'],
  advance_fee_lottery: ['cybercrime_portal', 'rbi_sachet', 'ftc_scams'],
  job_task_scam: ['cybercrime_portal', 'ftc_scams', 'sanchar_saathi'],
  remote_access: ['cybercrime_portal', 'sanchar_saathi', 'ftc_scams'],
  impersonation_kyc: ['sanchar_saathi', 'cybercrime_portal', 'ftc_scams'],
  investment_crypto: ['rbi_sachet', 'cybercrime_portal', 'ftc_scams'],
  other: ['cybercrime_portal', 'sanchar_saathi', 'ftc_scams'],
};

export const CATEGORY_LABELS: Record<ScamCategory, string> = {
  otp_credential: 'OTP / Credential Harvesting',
  advance_fee_lottery: 'Advance-Fee / Prize Fraud',
  job_task_scam: 'Fake Job / Prepaid Task Scam',
  remote_access: 'Remote-Access App Trap',
  impersonation_kyc: 'Impersonation / KYC Urgency',
  investment_crypto: 'Investment / Guaranteed Returns',
  other: 'General Suspicious Pattern',
};

export function getGuidesForReport(
  riskLevel: RiskLevel,
  categories: ScamCategory[],
): OfficialGuide[] {
  if (riskLevel !== 'high' && riskLevel !== 'suspicious') {
    return [GUIDE_CATALOG.cybercrime_portal, GUIDE_CATALOG.ftc_scams];
  }

  const orderedIds = new Set<string>();
  const effectiveCategories: ScamCategory[] = categories.length > 0 ? categories : ['other'];

  for (const cat of effectiveCategories) {
    for (const id of CATEGORY_TO_GUIDE_IDS[cat] ?? []) {
      orderedIds.add(id);
    }
  }

  return Array.from(orderedIds)
    .map((id) => GUIDE_CATALOG[id])
    .filter((g): g is OfficialGuide => Boolean(g));
}
