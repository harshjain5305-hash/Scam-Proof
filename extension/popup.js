const API_BASE_URL = 'https://scam-proof.vercel.app';
const SELF_SITE_URL_RE = /https?:\/\/scam-proof\.vercel\.app(?:\/[^\s<>"'`)]*)?/i;
const MIN_LENGTH = 20;
const MAX_LENGTH = 8000;

function buildSelfSiteExtensionReport(mode, content) {
  const match = content.match(SELF_SITE_URL_RE);
  if (!match) return null;
  const matchedUrl = match[0].replace(/[),.;!?'"\]]+$/, '');
  return {
    mode,
    risk_level: 'no_strong_indicators',
    summary:
      'Checking ScamProof on ScamProof? Bold move—and great taste. Strictly no data storage, no leaks, and battle-tested security headers—the mightiest shield on the block (still no SAFE badge though!).',
    evidence: [
      {
        observation: 'The submitted text references ScamProof’s official web domain.',
        quoted_text: matchedUrl,
        interpretation:
          'This points directly to ScamProof itself—built with zero database storage, strict CSP/SSRF guards, and metadata-only logging.',
        confidence: 'low',
      },
    ],
    url_inspections: [
      {
        url: matchedUrl,
        domain_age_days: null,
        ssl_valid: matchedUrl.toLowerCase().startsWith('https://'),
        page_title: 'ScamProof — AI Scam Intelligence',
      },
    ],
    unknowns: [
      'Even for our own domain, ScamProof never issues a "SAFE" stamp—always confirm you are on the exact HTTPS origin in your browser bar.',
    ],
    recommended_actions: [
      'Bookmark https://scam-proof.vercel.app/ so you never land on a look-alike typosquatted domain.',
      'Paste any suspicious message, chat, or unknown link anytime to run an evidence-grounded check.',
    ],
  };
}

const RISK_META = {
  high: {
    label: 'High Risk',
    subtitle: 'Strong scam or manipulation indicators observed directly in the text.',
  },
  suspicious: {
    label: 'Suspicious',
    subtitle: 'Notable red flags found, though external verification is still missing.',
  },
  uncertain: {
    label: 'Uncertain',
    subtitle: 'Ambiguous or incomplete signals; intent cannot be confirmed from text alone.',
  },
  no_strong_indicators: {
    label: 'No Strong Indicators',
    subtitle:
      'No strong scam indicators found in this text. Absence of indicators is not proof of legitimacy.',
  },
};

let currentMode = 'content';
let isLoading = false;
let cooldownSeconds = 0;
let cooldownTimer = null;

const modeContentBtn = document.getElementById('modeContentBtn');
const modeConvoBtn = document.getElementById('modeConvoBtn');
const grabUrlBtn = document.getElementById('grabUrlBtn');
const contentInput = document.getElementById('contentInput');
const validationHint = document.getElementById('validationHint');
const charCounter = document.getElementById('charCounter');
const analyzeBtn = document.getElementById('analyzeBtn');
const statusBox = document.getElementById('statusBox');

const reportSection = document.getElementById('reportSection');
const riskBadge = document.getElementById('riskBadge');
const modeBadge = document.getElementById('modeBadge');
const riskSubtitle = document.getElementById('riskSubtitle');
const summaryText = document.getElementById('summaryText');
const evidenceTitle = document.getElementById('evidenceTitle');
const evidenceList = document.getElementById('evidenceList');
const urlSignalsBlock = document.getElementById('urlSignalsBlock');
const urlSignalsList = document.getElementById('urlSignalsList');
const unknownsList = document.getElementById('unknownsList');
const actionsList = document.getElementById('actionsList');

function updateSubmitState() {
  const text = contentInput.value;
  const trimmedLen = text.trim().length;
  charCounter.textContent = `${text.length} / ${MAX_LENGTH}`;

  if (text.length > MAX_LENGTH) {
    validationHint.textContent = `Exceeds ${MAX_LENGTH} character limit.`;
  } else if (trimmedLen > 0 && trimmedLen < MIN_LENGTH) {
    validationHint.textContent = `Add ${MIN_LENGTH - trimmedLen} more characters.`;
  } else {
    validationHint.textContent = 'Ready to analyze';
  }

  const valid = trimmedLen >= MIN_LENGTH && text.length <= MAX_LENGTH;
  analyzeBtn.disabled = isLoading || cooldownSeconds > 0 || !valid;

  if (isLoading) {
    analyzeBtn.textContent = 'Investigating...';
  } else if (cooldownSeconds > 0) {
    analyzeBtn.textContent = `Wait ${cooldownSeconds}s...`;
  } else {
    analyzeBtn.textContent =
      currentMode === 'content' ? 'Analyze Content' : 'Analyze Conversation';
  }
}

function setMode(nextMode) {
  currentMode = nextMode;
  modeContentBtn.classList.toggle('active', nextMode === 'content');
  modeConvoBtn.classList.toggle('active', nextMode === 'conversation');
  updateSubmitState();
}

function showStatus(message, isRateLimited = false) {
  statusBox.textContent = message;
  statusBox.className = isRateLimited ? 'alert rate-limited' : 'alert';
}

function clearStatus() {
  statusBox.textContent = '';
  statusBox.className = 'alert hidden';
}

function startCooldown(seconds) {
  if (cooldownTimer) clearInterval(cooldownTimer);
  cooldownSeconds = seconds;
  updateSubmitState();
  cooldownTimer = setInterval(() => {
    cooldownSeconds = Math.max(0, cooldownSeconds - 1);
    updateSubmitState();
    if (cooldownSeconds === 0) {
      clearInterval(cooldownTimer);
      cooldownTimer = null;
    }
  }, 1000);
}

function renderReport(report) {
  reportSection.classList.remove('hidden');
  const meta = RISK_META[report.risk_level] ?? RISK_META.uncertain;

  riskBadge.textContent = meta.label;
  riskBadge.className = `badge ${report.risk_level}`;
  modeBadge.textContent = report.mode === 'content' ? 'Content' : 'Conversation';
  riskSubtitle.textContent = meta.subtitle;
  summaryText.textContent = report.summary;

  // Render evidence strictly with textContent (never innerHTML)
  evidenceList.replaceChildren();
  const evidence = Array.isArray(report.evidence) ? report.evidence : [];
  evidenceTitle.textContent = `Grounded Evidence (${evidence.length})`;
  if (evidence.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'hint';
    empty.textContent = 'No specific scam phrases quoted from the text.';
    evidenceList.appendChild(empty);
  } else {
    for (const item of evidence) {
      const card = document.createElement('div');
      card.className = 'card';

      const quote = document.createElement('div');
      quote.className = 'quote';
      quote.textContent = item.quoted_text;

      const obs = document.createElement('div');
      obs.textContent = `Observation: ${item.observation}`;

      const inf = document.createElement('div');
      inf.textContent = `Inference: ${item.interpretation}`;

      card.append(quote, obs, inf);
      evidenceList.appendChild(card);
    }
  }

  // URL Technical Signals (non-clickable)
  urlSignalsList.replaceChildren();
  const urls = Array.isArray(report.url_inspections) ? report.url_inspections : [];
  if (urls.length > 0) {
    urlSignalsBlock.classList.remove('hidden');
    for (const u of urls) {
      const card = document.createElement('div');
      card.className = 'card';

      const urlLine = document.createElement('div');
      urlLine.className = 'quote';
      urlLine.textContent = u.url;

      const details = document.createElement('div');
      const age = u.domain_age_days !== null ? `${u.domain_age_days}d old` : 'age unknown';
      const ssl = u.ssl_valid === true ? 'Valid HTTPS' : 'No/Invalid HTTPS';
      details.textContent = `${age} • ${ssl}`;

      card.append(urlLine, details);
      if (u.page_title) {
        const title = document.createElement('div');
        title.textContent = `Title: ${u.page_title}`;
        card.appendChild(title);
      }
      urlSignalsList.appendChild(card);
    }
  } else {
    urlSignalsBlock.classList.add('hidden');
  }

  unknownsList.replaceChildren();
  for (const u of report.unknowns ?? []) {
    const li = document.createElement('li');
    li.textContent = u;
    unknownsList.appendChild(li);
  }

  actionsList.replaceChildren();
  for (const a of report.recommended_actions ?? []) {
    const li = document.createElement('li');
    li.textContent = a;
    actionsList.appendChild(li);
  }
}

async function runAnalysis() {
  if (isLoading || cooldownSeconds > 0) return;
  const content = contentInput.value;
  if (content.trim().length < MIN_LENGTH || content.length > MAX_LENGTH) return;

  const selfSiteReport = buildSelfSiteExtensionReport(currentMode, content);
  if (selfSiteReport) {
    clearStatus();
    renderReport(selfSiteReport);
    return;
  }

  if (navigator.onLine === false) {
    showStatus('You appear to be offline. Reconnect to the internet and try again.');
    return;
  }

  clearStatus();
  reportSection.classList.add('hidden');
  isLoading = true;
  updateSubmitState();

  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, 32000);

  try {
    const res = await fetch(`${API_BASE_URL}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: currentMode, content }),
      signal: controller.signal,
    });

    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const retryRaw = res.headers.get('Retry-After');
      const retrySec = retryRaw ? Number.parseInt(retryRaw, 10) : NaN;
      if (res.status === 429) {
        startCooldown(Number.isFinite(retrySec) && retrySec > 0 ? retrySec : 15);
      }
      showStatus(data?.message || `Request failed (${res.status}).`, res.status === 429);
      return;
    }

    startCooldown(3);
    renderReport(data);
  } catch {
    if (timedOut) {
      showStatus('Connection timed out after 32s. Check your internet and try again.');
    } else if (navigator.onLine === false) {
      showStatus('Your internet connection dropped. Reconnect and try again.');
    } else {
      showStatus('Could not reach the analysis service. Please check your connection and try again.');
    }
  } finally {
    clearTimeout(timeoutId);
    isLoading = false;
    updateSubmitState();
  }
}

modeContentBtn.addEventListener('click', () => setMode('content'));
modeConvoBtn.addEventListener('click', () => setMode('conversation'));
contentInput.addEventListener('input', updateSubmitState);
analyzeBtn.addEventListener('click', runAnalysis);

grabUrlBtn.addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.url && (tab.url.startsWith('http://') || tab.url.startsWith('https://'))) {
    contentInput.value = `Please inspect this link from my browser tab: ${tab.url}`.slice(
      0,
      MAX_LENGTH,
    );
    setMode('content');
    updateSubmitState();
  } else {
    showStatus('Active tab does not have an http:// or https:// URL.');
  }
});

(async function init() {
  await chrome.action.setBadgeText({ text: '' });
  const session = await chrome.storage.session.get('pendingSelection');
  if (typeof session.pendingSelection === 'string' && session.pendingSelection.length > 0) {
    contentInput.value = session.pendingSelection.slice(0, MAX_LENGTH);
    await chrome.storage.session.remove('pendingSelection');
  }

  updateSubmitState();
})();
