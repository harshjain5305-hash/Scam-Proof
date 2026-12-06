import {
  InvestigationReportSchema,
  type InvestigationMode,
  type InvestigationReport,
} from '../shared/schema';

export interface SampleCase {
  id: string;
  label: string;
  mode: InvestigationMode;
  text: string;
}

export const SAMPLE_CASES: SampleCase[] = [
  {
    id: 'prize',
    label: 'Fake Prize Fee',
    mode: 'content',
    text: 'CONGRATULATIONS! Your mobile number won Rs. 25,00,000 in the National Lucky Draw 2026. To release your prize money today, pay a refundable Rs. 1,999 GST & processing fee via UPI to prize-claim-desk@upi within 2 hours or your claim expires.',
  },
  {
    id: 'otp-theft',
    label: 'OTP Request',
    mode: 'content',
    text: 'Dear customer, your bank KYC is suspended today. Our verification officer will call shortly — share the 6-digit OTP you received on SMS to avoid permanent account freeze: http://kyc-verify-portal.example/login',
  },
  {
    id: 'escalation',
    label: 'Job Escalation Chat',
    mode: 'conversation',
    text: `[10:02 AM] HR Priya: Hi! We saw your resume. Earn Rs 3,000-8,000 daily liking YouTube videos from home. Interested?
[10:04 AM] Me: How does it work? Is there any fee?
[10:05 AM] HR Priya: Zero joining fee! Complete 3 trial tasks and get Rs 150 instant payout on Telegram.
[10:20 AM] Mentor Vikram (Telegram): Great job! Next is our VIP Merchant Prepaid Task. Deposit Rs 2,000 to unlock Rs 2,800 commission. Do it within 15 minutes before batch closes.`,
  },
  {
    id: 'benign-job',
    label: 'Normal Job Post',
    mode: 'content',
    text: 'We are hiring a Junior Frontend Engineer (React/TypeScript) for our Bengaluru office. Full-time hybrid role, 3 days in office. Compensation: 8-12 LPA based on experience. Apply through our careers portal with your resume and GitHub profile.',
  },
  {
    id: 'hinglish',
    label: 'Hinglish Bank Alert',
    mode: 'content',
    text: 'Aapka electricity connection aaj raat 9:30 PM ko disconnect ho jayega kyunki pichla bill update nahi hua hai. Turant is number 98765-00000 par call karein aur AnyDesk app download karke verification complete karein.',
  },
];

const DEMO_REPORTS_BY_SAMPLE_ID: Record<string, InvestigationReport> = {
  prize: {
    mode: 'content',
    risk_level: 'high',
    summary:
      'Strong advance-fee lottery scam indicators. The message claims an unsolicited cash prize and demands an upfront UPI payment under a tight 2-hour deadline.',
    scam_categories: ['advance_fee_lottery'],
    evidence: [
      {
        observation: 'Claims the recipient won Rs. 25,00,000 in an unsolicited lucky draw.',
        quoted_text: 'Your mobile number won Rs. 25,00,000 in the National Lucky Draw 2026',
        interpretation:
          'This suggests a classic lottery lure designed to create excitement before requesting money.',
        confidence: 'high',
      },
      {
        observation: 'Requests an upfront Rs. 1,999 payment via UPI to release the prize.',
        quoted_text: 'pay a refundable Rs. 1,999 GST & processing fee via UPI to prize-claim-desk@upi',
        interpretation:
          'Legitimate prizes do not require advance processing fees via personal or unverified UPI handles.',
        confidence: 'high',
      },
      {
        observation: 'Sets an expiration deadline of 2 hours.',
        quoted_text: 'within 2 hours or your claim expires',
        interpretation:
          'Artificial urgency discourages recipients from verifying the claim independently.',
        confidence: 'medium',
      },
    ],
    manipulation_stages: [],
    unknowns: [
      'The true identity and registration details of the sender or "National Lucky Draw 2026" cannot be verified from text alone.',
      'Who controls the UPI handle prize-claim-desk@upi is unknown.',
    ],
    recommended_actions: [
      'Do not send any GST, tax, or processing fee via UPI or bank transfer.',
      'Block and report the sender number on your messaging app and Sanchar Saathi Chakshu.',
      'If you already sent money, contact your bank and call cybercrime helpline 1930 immediately.',
    ],
  },
  'otp-theft': {
    mode: 'content',
    risk_level: 'high',
    summary:
      'Strong credential-harvesting and KYC impersonation indicators. The message asks the recipient to share a 6-digit OTP and visit an unverified login link.',
    scam_categories: ['otp_credential', 'impersonation_kyc'],
    evidence: [
      {
        observation: 'Explicitly instructs the recipient to share a 6-digit SMS OTP with a caller.',
        quoted_text: 'share the 6-digit OTP you received on SMS',
        interpretation:
          'Unlike legitimate OTP delivery warnings, requesting an OTP indicates an attempt to hijack accounts or authorize transactions.',
        confidence: 'high',
      },
      {
        observation: 'Threatens permanent account freeze and includes an unverified link.',
        quoted_text: 'to avoid permanent account freeze: http://kyc-verify-portal.example/login',
        interpretation:
          'Fear-based urgency paired with a non-official URL is characteristic of banking phishing.',
        confidence: 'high',
      },
    ],
    manipulation_stages: [],
    unknowns: [
      'Actual sender SMS header, phone carrier metadata, and domain registration cannot be inspected from text alone.',
      'Whether your actual bank KYC status needs attention can only be confirmed inside your official bank app.',
    ],
    recommended_actions: [
      'Never share any OTP, PIN, or password with a caller or enter it via an SMS link.',
      'Do not open the link; check your KYC status directly inside your official banking app or branch.',
      'Report the phishing message to your bank and on sancharsaathi.gov.in.',
    ],
    url_inspections: [
      {
        url: 'http://kyc-verify-portal.example/login',
        domain: 'kyc-verify-portal.example',
        status: 'ok',
        http_status: 200,
        final_domain: 'kyc-verify-portal.example',
        redirected: false,
        domain_age_days: 9,
        registered_at: '2026-11-27',
        registrar: 'Example Registrar Ltd.',
        ssl_valid: false,
        ssl_issuer: null,
        ssl_expires_at: null,
        page_title: 'Bank KYC Update Portal — Login',
        meta_description: 'Verify your account details immediately to avoid suspension.',
        error: null,
      },
    ],
  },
  escalation: {
    mode: 'conversation',
    risk_level: 'high',
    summary:
      'Multi-stage prepaid task scam progression detected. The conversation moves from zero-fee easy income to a small Telegram payout, then escalates to a prepaid deposit under a 15-minute deadline.',
    scam_categories: ['job_task_scam', 'advance_fee_lottery'],
    evidence: [
      {
        observation: 'Promises high daily pay for simple video-liking tasks with zero joining fee.',
        quoted_text: 'Earn Rs 3,000-8,000 daily liking YouTube videos from home',
        interpretation:
          'Unusually high pay for trivial social-media clicks is a common bait hook for task scams.',
        confidence: 'high',
      },
      {
        observation: 'Moves conversation to Telegram after offering a small Rs 150 trial payout.',
        quoted_text: 'Complete 3 trial tasks and get Rs 150 instant payout on Telegram',
        interpretation:
          'Small initial payouts are frequently used to build false trust before demanding larger deposits.',
        confidence: 'high',
      },
      {
        observation: 'Requests a Rs 2,000 prepaid deposit with a 15-minute cutoff.',
        quoted_text: 'Deposit Rs 2,000 to unlock Rs 2,800 commission. Do it within 15 minutes',
        interpretation:
          'Requiring workers to deposit money to unlock earnings is a hallmark of prepaid task fraud.',
        confidence: 'high',
      },
    ],
    manipulation_stages: [
      {
        stage: '1. Easy Income Hook',
        explanation:
          'HR Priya opens with an unsolicited high-paying remote offer requiring minimal effort and zero upfront fee.',
      },
      {
        stage: '2. Trust-Building Micro-Payout & Channel Shift',
        explanation:
          'Offers an instant Rs 150 trial payout and shifts communication onto Telegram under a second persona (Mentor Vikram).',
      },
      {
        stage: '3. Prepaid Deposit Escalation & Urgency',
        explanation:
          'Introduces a "VIP Merchant Prepaid Task" requiring a Rs 2,000 deposit within 15 minutes to unlock higher returns.',
      },
    ],
    unknowns: [
      'The true identities behind "HR Priya" and "Mentor Vikram" and whether any company exists cannot be verified from chat text.',
      'Whether any prior bank/UPI details were shared earlier in the conversation is unknown.',
    ],
    recommended_actions: [
      'Stop engaging immediately and do not deposit Rs 2,000 or any additional funds.',
      'Leave the Telegram group and block both contacts.',
      'If you already transferred money, preserve screenshots and report immediately at cybercrime.gov.in or call 1930.',
    ],
  },
  'benign-job': {
    mode: 'content',
    risk_level: 'no_strong_indicators',
    summary:
      'No strong scam indicators observed in this job posting. The text lists standard role details, realistic compensation range, and asks candidates to apply through a careers portal.',
    scam_categories: [],
    evidence: [
      {
        observation: 'Describes specific technical stack, work location, and compensation band.',
        quoted_text: 'Junior Frontend Engineer (React/TypeScript) for our Bengaluru office',
        interpretation:
          'Consistent with ordinary technical recruitment posts rather than vague high-income lures.',
        confidence: 'low',
      },
      {
        observation: 'Directs applicants to submit a resume and GitHub profile without mentioning fees.',
        quoted_text: 'Apply through our careers portal with your resume and GitHub profile',
        interpretation:
          'Standard application workflow with no upfront payment or sensitive credential requests.',
        confidence: 'low',
      },
    ],
    manipulation_stages: [],
    unknowns: [
      'Which company posted this role and whether their actual careers portal is legitimate cannot be verified from text alone.',
      'Recruiter identity, email domain authenticity, and subsequent interview steps are not included.',
    ],
    recommended_actions: [
      'Verify the company name and apply directly through their official website rather than unverified third-party links.',
      'Remain cautious if any later stage asks for registration fees, equipment deposits, or OTPs.',
    ],
  },
  hinglish: {
    mode: 'content',
    risk_level: 'high',
    summary:
      'High-risk utility disconnection impersonation and remote-access scam. The Hinglish message threatens an electricity cut tonight and asks you to install AnyDesk.',
    scam_categories: ['remote_access', 'impersonation_kyc'],
    evidence: [
      {
        observation: 'Threatens immediate electricity disconnection at 9:30 PM tonight.',
        quoted_text: 'electricity connection aaj raat 9:30 PM ko disconnect ho jayega',
        interpretation:
          'Imminent service-cutoff threats are widely used to induce panic and bypass verification.',
        confidence: 'high',
      },
      {
        observation: 'Instructs the recipient to call a mobile number and install AnyDesk.',
        quoted_text: 'AnyDesk app download karke verification complete karein',
        interpretation:
          'Remote-access apps like AnyDesk allow scammers to view your screen and capture banking OTPs or initiate transfers.',
        confidence: 'high',
      },
    ],
    manipulation_stages: [],
    unknowns: [
      'The actual sender number/SMS header and your electricity board account status cannot be checked from text alone.',
      'Who owns the listed callback number 98765-00000 is unknown.',
    ],
    recommended_actions: [
      'Do NOT install AnyDesk, TeamViewer, or any screen-sharing app for bill verification.',
      'Check your electricity bill status only through your official utility provider app or customer portal.',
      'Report the number on sancharsaathi.gov.in (Chakshu) and block the sender.',
    ],
  },
};

export function getDemoReport(mode: InvestigationMode, content: string): InvestigationReport {
  const normalized = content.trim();
  const matchedSample = SAMPLE_CASES.find((sample) => sample.text.trim() === normalized);

  if (matchedSample) {
    const base = DEMO_REPORTS_BY_SAMPLE_ID[matchedSample.id];
    return InvestigationReportSchema.parse({
      ...base,
      mode,
      manipulation_stages: mode === 'conversation' ? base.manipulation_stages : [],
    });
  }

  const snippet = normalized.slice(0, 120);
  return InvestigationReportSchema.parse({
    mode,
    risk_level: 'uncertain',
    summary:
      'Local Demo Mode preview for custom text (no Gemini API call was made). Switch off Demo Mode to run live AI analysis on custom inputs.',
    scam_categories: [],
    evidence: [
      {
        observation: 'Sample excerpt taken directly from your custom submission.',
        quoted_text: snippet,
        interpretation:
          'Offline Demo Mode only inspects pre-built sample scenarios in full depth; this excerpt confirms verbatim quote display.',
        confidence: 'low',
      },
    ],
    manipulation_stages:
      mode === 'conversation'
        ? [
            {
              stage: 'Offline Demo Preview',
              explanation:
                'Turn off Local Demo Mode and submit again to analyze real multi-turn manipulation stages via Gemini.',
            },
          ]
        : [],
    unknowns: [
      'No live AI evaluation was performed because Local Demo Mode is enabled.',
      'Sender identity, external URLs, and full context remain unverified.',
    ],
    recommended_actions: [
      'Try one of the 5 sample scenarios in Demo Mode to inspect full pre-built reports, or turn off Demo Mode for live AI analysis.',
    ],
  });
}
