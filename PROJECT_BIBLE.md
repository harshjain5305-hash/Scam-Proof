# PROJECT_BIBLE.md — ScamProof (AI Scam Intelligence)

**Production URL:** [https://scam-proof.vercel.app/](https://scam-proof.vercel.app/)  
**Status:** Production-ready web application + Manifest V3 Chrome Extension

---

## 1. Product Vision & Core Principles

ScamProof is an evidence-grounded scam and social-engineering investigation platform. It helps everyday users evaluate suspicious SMS messages, emails, job offers, WhatsApp/Telegram chat transcripts, and URLs without black-box verdicts.

### Non-Negotiable Trust Rules
1. **No `"SAFE"` Label:** The risk scale has four levels—`high`, `suspicious`, `uncertain`, and `no_strong_indicators`. Absence of red flags in text is never presented as proof of legitimacy.
2. **Verbatim Quote Grounding:** Every evidence item must quote an exact substring from the user's submission (verified server-side).
3. **Observation vs. Inference Separation:** Every finding separates what is literally present in the text (`observation`) from what it suggests (`interpretation`).
4. **First-Class Unknowns:** Every report explicitly lists what cannot be verified from text alone (`unknowns`).
5. **Zero Storage & Plain-Text Safety:** No database, no user accounts, `Cache-Control: no-store`, metadata-only logs, and submitted URLs are never rendered as clickable links.

---

## 2. System Architecture

```text
Browser SPA (React + Vite + Tailwind)  ──┐
                                          ├──▶ POST /api/analyze (Vercel Serverless Function)
Chrome Extension (MV3, extension/)     ──┘      ├─ CORS & Origin/CSRF Check (403)
                                                ├─ Method (405), Content-Type (415), Size <= 24KB (413)
                                                ├─ Prototype-Key Guard + Strict Zod Validation (400)
                                                ├─ Multi-Tier Rate Limit + Duplicate Guard (429)
                                                ├─ Self-Site Easter Egg Check (shared/selfCheck.ts)
                                                ├─ Parallel Execution:
                                                │    ├─ Gemini Flash Structured Output (lib/gemini.ts)
                                                │    └─ SSRF-Safe Live URL Inspector (lib/urlInspector.ts)
                                                ├─ Grounding & Consistency Checks (lib/checks.ts)
                                                └─ Validated InvestigationReport OR Typed ApiError
```

- **Single Repo, Same-Origin Deploy:** Frontend and `/api/*` serverless functions deploy together on Vercel.
- **Local Dev API Bridge:** `vite.config.ts` includes a dev-only `vercelApiDevPlugin` using `server.ssrLoadModule` so `npm run dev` runs `/api/health` and `/api/analyze` locally without needing `vercel dev`.

---

## 3. Repository Structure

| Path | Purpose |
|---|---|
| `api/analyze.ts` | `POST /api/analyze` handler (CORS, CSRF, validation, rate limits, Gemini + URL inspection) |
| `api/health.ts` | `GET /api/health` deploy verification (`{ ok: true }`) |
| `lib/gemini.ts` | `@google/genai` SDK client (`gemini-3.5-flash-lite`), `ipv4first` DNS, JSON schema, timeout/retry, safety-block handling |
| `lib/prompts.ts` | System instruction, delimiter boundary, OTP delivery vs. request rules, Hindi/Marathi/Hinglish rules |
| `lib/checks.ts` | Quote grounding (NFC + whitespace + case), risk/evidence consistency, rate limiters, duplicate & prototype guards |
| `lib/urlInspector.ts` | SSRF-guarded RDAP domain age, Node `tls` SSL status, bounded `64 KB` HTML `<title>`/`<meta>` fetch |
| `shared/schema.ts` | Shared Zod schemas, `sanitizeTextInput`, input limits, and typed error codes |
| `shared/selfCheck.ts` | Instant Easter-egg self-check report for `https://scam-proof.vercel.app/*` |
| `src/App.tsx` | SPA view controller (`/`, `/investigate`, `/about`, `/privacy`, `404`), offline/slow-network & cancel handling |
| `src/InputPanel.tsx` | Mode toggle, sample scenarios, dev-only Demo Mode, occasional one-liner tips, validation, retry/cancel UI |
| `src/ReportView.tsx` | Tabbed report, confidence filters, manipulation timeline, interactive action checklist + relief animation, URL signals, official guides |
| `src/InfoPages.tsx` | `AboutPage`, `ExtensionDownloadSection`, `PrivacyPolicyPage`, `FaqSection`, `NotFoundPage` |
| `src/advisories.ts` | Curated static official reporting portals (`cybercrime.gov.in`, `sancharsaathi.gov.in`, `sachet.rbi.org.in`, `consumer.ftc.gov`) |
| `src/demoData.ts` | Local dev-only (`import.meta.env.DEV`) offline sample reports |
| `src/api.ts` | Client `fetch('/api/analyze')` wrapper with offline detection & `32s` timeout |
| `extension/` | Manifest V3 Chrome Extension (`manifest.json`, `background.js`, `popup.html`, `popup.css`, `popup.js`, `icons/*.png`) |
| `public/` | Static assets (`favicon.svg`, packed `scamproof-extension.zip`) |
| `scripts/pack-extension.mjs` | Pure-Node ZIP packager executed automatically on `npm run dev` and `prebuild` |
| `tests/` | Vitest suite (`engine`, `api`, `security`, `urlInspector`, `selfCheck`, `demo`, `client-api`) |
| `vercel.json` | `framework: "vite"`, `outputDirectory: "dist"`, `maxDuration: 30`, SPA & favicon rewrites, security headers |

---

## 4. API Contract & Shared Schemas (`shared/schema.ts`)

### `GET /api/health`
- Returns `200 OK` `{ "ok": true }` with `Cache-Control: no-store` and `X-Content-Type-Options: nosniff`.

### `POST /api/analyze`
- **Request:** `{ "mode": "content" | "conversation", "content": string }`
  - `MIN_CONTENT_LENGTH = 20` (non-whitespace characters)
  - `MAX_CONTENT_LENGTH = 8000`
  - `MAX_BODY_BYTES = 24 * 1024` (24 KB)
- **Success (`200 OK`):** `InvestigationReport`:
  - `mode`: `"content" | "conversation"` (assigned server-side)
  - `risk_level`: `"high" | "suspicious" | "uncertain" | "no_strong_indicators"`
  - `summary`: string
  - `scam_categories`: up to `3` enum tags (`otp_credential`, `advance_fee_lottery`, `job_task_scam`, `remote_access`, `impersonation_kyc`, `investment_crypto`, `other`; cleared to `[]` unless `high` or `suspicious`)
  - `evidence`: up to `6` items (`observation`, `quoted_text`, `interpretation`, `confidence`)
  - `manipulation_stages`: up to `6` items (populated only in `conversation` mode; forced to `[]` in `content` mode)
  - `unknowns`: `1` to `6` strings
  - `recommended_actions`: `1` to `6` strings
  - `url_inspections` (optional): up to `2` `UrlInspectionResult` objects
- **Typed Errors (`{ "error": ApiErrorCode, "message": string }`):**
  - `400` `invalid_input`
  - `403` `forbidden_origin`
  - `405` `method_not_allowed`
  - `413` `payload_too_large`
  - `415` `unsupported_media_type`
  - `422` `analysis_blocked` (upstream Gemini safety filter)
  - `429` `rate_limited` (with `Retry-After` header)
  - `502` `upstream_unavailable` | `invalid_model_output`

---

## 5. AI Engine & Verification (`lib/gemini.ts`, `lib/prompts.ts`, `lib/checks.ts`)

- **Model & SDK:** Uses `@google/genai` (`GoogleGenAI`) with `gemini-3.5-flash-lite` (overridable via `GEMINI_MODEL`).
- **DNS Fix:** Calls `dns.setDefaultResultOrder('ipv4first')` at startup to prevent Windows/local Node `fetch failed` IPv6 stalls.
- **Structured Output:** Enforces `responseMimeType: "application/json"` and `responseJsonSchema` (`MODEL_REPORT_JSON_SCHEMA`), `temperature: 0.1`, `maxOutputTokens: 2048`.
- **Timeouts & Retries:** `TOTAL_BUDGET_MS = 26_000`, `FIRST_ATTEMPT_TIMEOUT_MS = 22_000`, at most `1` retry on retryable 5xx/timeout errors if `>= 8_000 ms` remain.
- **Prompt Rules:**
  - User input is enclosed in `<<<UNTRUSTED_USER_CONTENT_START>>> ... <<<UNTRUSTED_USER_CONTENT_END>>>` with delimiter-breakout neutralization (`sanitizeDelimitedInput`).
  - Distinguishes legitimate OTP delivery warnings (*"do not share"*) from OTP-theft requests.
  - Adapts explanation language to English, Hindi, Marathi, or Hinglish while keeping quotes verbatim in original script.
- **Grounding & Consistency (`applyGroundingAndConsistencyChecks`):**
  - Normalizes `NFC`, collapses whitespace, lowercases to verify `quoted_text` is a substring of submitted text. Drops ungrounded items; rejects entire response (`502 invalid_model_output`) if `> 50%` fail.
  - Rejects `high` / `suspicious` with `0` grounded evidence items.
  - Rejects `no_strong_indicators` paired with `>= 2` `high`-confidence evidence items.

---

## 6. Live URL Inspector (`lib/urlInspector.ts`)

Runs in parallel with Gemini (`Promise.all`) so it adds zero sequential delay to AI latency; inspection errors never crash or block the AI report.
- **Extraction:** Up to `2` unique `http://` / `https://` URLs (`extractHttpUrls`).
- **SSRF Protection:** Blocks `localhost`, `.local`, `.internal`, loopback (`127.0.0.0/8`, `::1`), private (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `fc00::/7`), link-local / cloud metadata (`169.254.0.0/16`, `fe80::/10`), CGNAT (`100.64.0.0/10`), and IPv4-mapped IPv6 (`::ffff:...`), including across up to `2` redirects.
- **Signals (`4,000 ms` budget per URL):**
  1. **Domain Age (RDAP):** Queries `https://rdap.org/domain/<registrable-domain>` for `registered_at`, `domain_age_days`, and `registrar`. UI flags `< 30` days as **Newly Registered**.
  2. **SSL/TLS Status:** Node `tls.connect` on port `443` checking `ssl_valid`, `ssl_issuer`, and `ssl_expires_at`.
  3. **Page Metadata:** Bounded `GET` (`max 64 KB`, `text/html` only) extracting stripped plain-text `<title>`, `<meta name="description">`, `http_status`, and `final_domain`.

---

## 7. Security, XSS & Abuse Protections

- **Input/Output Sanitization (`sanitizeTextInput`):** Strips NUL bytes, unsafe C0/C1 control characters, and Unicode bidirectional override characters (`U+200E`, `U+200F`, `U+202A–U+202E`, `U+2066–U+2069`) across incoming requests, model outputs, and URL metadata.
- **XSS Prevention:** React renders all fields as plain text nodes; `extension/popup.js` uses `.textContent` exclusively (`innerHTML` and `dangerouslySetInnerHTML` are never used). `extractHtmlMetadata` strips nested `<[^>]*>` tags.
- **HTTP Security Headers (`vercel.json`):** Strict `Content-Security-Policy` (`script-src 'self'`, `form-action 'none'`, `object-src 'none'`, `frame-ancestors 'none'`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Strict-Transport-Security`.
- **API Abuse & CSRF Guards (`api/analyze.ts`):**
  - `Origin` check (`403 forbidden_origin`) allowing `https://scam-proof.vercel.app`, `https://scam-proof-*.vercel.app`, `chrome-extension://*`, `localhost`, `127.0.0.1`, same-origin `Host`, and `ALLOWED_EXTENSION_ORIGIN`.
  - Requires `Content-Type: application/json` (`415`), `.strict()` Zod keys, prototype-pollution key rejection (`__proto__`, `constructor`, `prototype`).
  - Rate limiters: per-IP `15 req/min` + `3s` burst throttle + `60 req/hour`; global `15 req/min` + `150 req/hour`; `InMemoryDuplicateGuard` (max `3` identical submissions per IP in `60s`).
- **Privacy Logging:** Logs only `{ event, mode, inputLength, latencyMs, status, error }`. Never logs user text, prompts, or model output.

---

## 8. Frontend UX, Pages & Chrome Extension

- **Routes (`src/App.tsx`):** `/` (Overview), `/investigate` (Workspace & Report), `/about` (About & Chrome Extension download/guide), `/privacy` (Privacy Policy), and `404 Not Found` (`NotFoundPage`) for any unknown path.
- **Workspace Features (`src/InputPanel.tsx`):**
  - 5 sample scenarios (`Fake Prize Fee`, `OTP Request`, `Job Escalation Chat`, `Normal Job Post`, `Hinglish Bank Alert`).
  - Local dev-only **Demo Mode (No API)** (`import.meta.env.DEV`) stripped from production bundles.
  - Occasional random one-liner tips (`WORKSPACE_TIPS`).
  - Offline detection (`navigator.onLine` + events), `10s` slow-connection notice with **Cancel**, `32s` fetch timeout, and **Retry** button.
- **Report Features (`src/ReportView.tsx`):**
  - Quick-stats strip, section tabs, confidence filters, copy-quote & copy-report buttons, vertical manipulation timeline, interactive action checklist with animated completion relief banner, curated official guides (`src/advisories.ts`), and "How to read this report" guide.
- **Self-Site Easter Egg (`shared/selfCheck.ts`):** Submitting `https://scam-proof.vercel.app/*` returns an instant, zero-quota playful-yet-professional self-check report across Web App, API, and Chrome Extension.
- **Chrome Extension (`extension/`):**
  - Locked to `https://scam-proof.vercel.app` (no editable URL field or exposed endpoint URL).
  - Supports right-click **Investigate with ScamProof** on selected text and **Use Tab URL** in the popup.
  - Bundled with PNG logos (`extension/icons/icon16.png`, `icon48.png`, `icon128.png`) into `/scamproof-extension.zip` via `scripts/pack-extension.mjs`.

---

## 9. Environment Variables & Operations

| Variable | Scope | Description |
|---|---|---|
| `GEMINI_API_KEY` | Server-only (`.env.local` / Vercel Env) | Required for live AI analysis. Never prefix with `VITE_`. |
| `GEMINI_MODEL` | Server-only (optional) | Defaults to `gemini-3.5-flash-lite`. |
| `ALLOWED_EXTENSION_ORIGIN` | Server-only (optional) | Additional allowed CORS origin if needed. |

### Production Checklist
- Set `GEMINI_API_KEY` in Vercel (Production & Preview) and configure a hard quota cap in Google AI Studio / Google Cloud.
- Note that in-memory rate limiters reset on cold starts and are per warm instance; add Vercel WAF rules or Upstash Redis (`@upstash/ratelimit`) for distributed enforcement.

---

## 10. Commands & Test Suite

```bash
npm run dev            # Packs extension zip + starts Vite + local /api/* bridge
npm run pack:extension # Rebuilds public/scamproof-extension.zip from extension/
npm run typecheck      # Runs tsc --noEmit
npm test               # Runs Vitest suite (7 files, 52 tests)
npm run build          # Runs prebuild + tsc --noEmit + vite build -> dist/
```

Test files in `tests/`:
- `tests/engine.test.ts` (16 tests): Schema limits, delimiters, Hindi/NFC grounding, consistency rules, rate limiters, Gemini retries & safety blocks.
- `tests/api.test.ts` (9 tests): `/api/health`, `/api/analyze` methods, size limits, rate limits, metadata-only logging, extension CORS.
- `tests/security.test.ts` (9 tests): Control/bidi sanitization, strict keys, HTML tag stripping, `403` origin, `415` content-type, prototype pollution, duplicate flood, `scam-proof.vercel.app` CORS.
- `tests/urlInspector.test.ts` (6 tests): URL extraction cap, SSRF IP/DNS blocking, HTML metadata & RDAP parsing.
- `tests/client-api.test.ts` (7 tests): Valid/partial 200 handling, `429` `Retry-After`, network/offline/`32s` timeout/`504` handling.
- `tests/selfCheck.test.ts` (3 tests): `scam-proof.vercel.app/*` matching, lookalike rejection, zero-Gemini API handling.
- `tests/demo.test.ts` (2 tests): Offline demo scenarios schema & grounding verification.
