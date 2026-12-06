# ScamProof — AI Scam Intelligence

**Live Production App:** [https://scam-proof.vercel.app/](https://scam-proof.vercel.app/)

ScamProof is an evidence-grounded scam and social-engineering investigation web app (plus companion Manifest V3 Chrome Extension) built with **React, Vite, TypeScript, Tailwind CSS, Zod**, and **Vercel serverless functions** powered by the official Google GenAI SDK (`@google/genai`).

---

## Core Principles & Features

- **Two Investigation Modes, One Shared Engine:**
  - **Content Investigation (`/investigate`):** Evaluates a single SMS, email, job offer, or pasted URL string.
  - **Conversation Investigation (`/investigate`):** Evaluates multi-message chat transcripts (such as WhatsApp/Telegram exports) and traces manipulation stages & escalation sequences.
- **Four-Level Risk Scale (No `"SAFE"` Label):**
  - `high` | `suspicious` | `uncertain` | `no_strong_indicators`
  - Absence of red flags in text is never framed as proof of legitimacy.
- **Server-Side Trust & Grounding Checks (`lib/checks.ts`):**
  - **Structured Output + Zod (`shared/schema.ts`):** Uses Gemini `responseMimeType: "application/json"` + `responseJsonSchema` validated strictly by Zod on both server and client.
  - **Verbatim Quote Grounding:** Normalizes Unicode NFC, whitespace, and case to confirm every `quoted_text` appears in the submitted input. Drops ungrounded items and rejects the response (`502 invalid_model_output`) if more than half fail.
  - **Consistency Checks:** Rejects `high` or `suspicious` risk with zero grounded evidence, rejects `no_strong_indicators` paired with 2+ high-confidence findings, clears `manipulation_stages` in `content` mode, and clears `scam_categories` when risk is `uncertain` or `no_strong_indicators`.
- **Live URL Inspector (`lib/urlInspector.ts`):**
  - Runs in parallel with Gemini for up to `2` HTTP/HTTPS URLs (`4s` timeout) behind strict SSRF IP-blocking (`localhost`, `.local`, `.internal`, loopback, private, link-local/cloud metadata `169.254.169.254`, CGNAT, and IPv6 local/mapped addresses).
  - Checks **RDAP domain age**, **TLS/SSL certificate status**, and bounded **HTML `<title>` / `<meta name="description">`** (max `64 KB`, no JS execution).
  - Displayed in a dedicated **URL Technical Signals** tab with non-clickable URLs.
- **Report Workspace & Official Advisories (`src/ReportView.tsx`, `src/advisories.ts`):**
  - Tabbed report view (`All Sections`, `Evidence`, `URL Signals`, `Manipulation`, `Actions & Unknowns`, `Official Guides`).
  - Confidence filter pills (`All`, `High`, `Medium`, `Low`), one-click quote/report copy, interactive safety action checklist with completion relief animation, and curated static official reporting portals (`cybercrime.gov.in`, `sancharsaathi.gov.in`, `sachet.rbi.org.in`, `consumer.ftc.gov/scams`).
- **Pages, Multilingual Support & UX Resilience:**
  - Supports **English, Hindi, Marathi, and Hinglish** (keeps quoted evidence in original script).
  - Includes **About & Extension**, **Privacy Policy**, collapsible **FAQ**, occasional random one-liner workspace tips, and a styled **404 Not Found** page (`vercel.json` SPA rewrites).
  - Includes a self-site check (`shared/selfCheck.ts`) when `https://scam-proof.vercel.app/*` is submitted (saves Gemini quota and works offline).
  - Explicit **offline detection**, `10s` slow-connection notice with **Cancel**, `32s` client timeout, and one-click **Retry** on transient failures.

---

## Security, Privacy & Abuse Protection

- **Prompt Injection Boundary (`lib/prompts.ts`):** Instructions live in `systemInstruction`; user text is wrapped inside `<<<UNTRUSTED_USER_CONTENT_START>>> ... <<<UNTRUSTED_USER_CONTENT_END>>>` with boundary-marker neutralization.
- **XSS & Spoofing Protection:**
  - `sanitizeTextInput` (`shared/schema.ts`) strips NUL bytes, unsafe control characters, and Unicode bidirectional override characters on both request input and model/metadata output.
  - HTML metadata extraction strips nested `<...>` tags; React and the extension render everything strictly as plain text (`textContent`, never `dangerouslySetInnerHTML` or `innerHTML`).
  - Strict CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, and `Strict-Transport-Security` in `vercel.json`.
- **API Misuse, CSRF & Rate Limiting (`api/analyze.ts`):**
  - Origin/CSRF guard (`403 forbidden_origin`) allowing `https://scam-proof.vercel.app`, its Vercel preview subdomains, `chrome-extension://*`, `localhost`, and `127.0.0.1`.
  - Requires `Content-Type: application/json` (`415 unsupported_media_type`), `24 KB` payload cap (`413`), strict Zod keys + prototype-pollution key blocking (`400`).
  - Multi-tier in-memory rate limiting aligned with the Gemini free tier (`15` req/min + `3s` burst throttle + `60` req/hour per IP, `15` req/min + `150` req/hour global, and `InMemoryDuplicateGuard` blocking repeated identical submissions).
  - *Note on serverless scaling:* In-memory limiters are per warm instance and reset on cold starts. For cross-instance enforcement on Vercel, enable Vercel WAF rate-limiting rules or plug in Upstash Redis (`@upstash/ratelimit`), and set a hard quota cap on `GEMINI_API_KEY` in Google Cloud / AI Studio.
- **Zero Storage & Metadata-Only Logs:** No database; responses set `Cache-Control: no-store`. Server logs record only `mode`, `inputLength`, `latencyMs`, `status`, and `error`.

---

## Project Structure

```text
├── api/
│   ├── analyze.ts          # POST /api/analyze (CORS, guards, rate limit, Gemini + URL inspector)
│   └── health.ts           # GET /api/health
├── lib/
│   ├── checks.ts           # Grounding, consistency, rate limiters, duplicate & prototype guards
│   ├── gemini.ts           # @google/genai SDK integration, structured JSON schema, timeout/retry
│   ├── prompts.ts          # System prompt + delimited user prompt builder
│   └── urlInspector.ts     # SSRF-guarded RDAP, TLS, and bounded HTML title/meta inspector
├── shared/
│   ├── schema.ts           # Shared Zod schemas, sanitization, and constants
│   └── selfCheck.ts        # Self-site check helper for https://scam-proof.vercel.app/*
├── src/
│   ├── App.tsx             # SPA views, pathname/404 sync, offline/slow-network handling
│   ├── InputPanel.tsx      # Mode switch, samples, dev-only Demo Mode, tips, validation, alerts
│   ├── ReportView.tsx      # Tabbed report, filters, timeline, checklist, URL signals, guides
│   ├── InfoPages.tsx       # About & Extension download/guide, Privacy Policy, FAQ, 404 page
│   ├── advisories.ts       # Curated official reporting portals
│   ├── demoData.ts         # Local dev-only offline demo scenarios
│   └── api.ts              # Client fetch wrapper with offline detection & 32s timeout
├── extension/              # Manifest V3 Chrome Extension source + PNG icons
├── public/                 # Static assets (favicon.svg + packed scamproof-extension.zip)
├── scripts/
│   └── pack-extension.mjs  # Pure-Node zip packager run automatically on dev & prebuild
├── tests/                  # Vitest suite (52 unit, API, security, URL, demo, self-check, client tests)
├── index.html
├── vercel.json
└── vite.config.ts          # Includes dev-only API bridge for npm run dev
```

---

## Local Development

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment variables:**
   Copy `.env.example` to `.env.local` (gitignored) and set your server-side key (never prefix with `VITE_`):
   ```env
   GEMINI_API_KEY=your_actual_gemini_api_key
   ```
   Optional: override the default Flash model (`gemini-3.5-flash-lite`) with `GEMINI_MODEL=...`.
3. **Run the dev server** (packs the Chrome Extension `.zip` and starts Vite + local `/api/*` bridge):
   ```bash
   npm run dev
   ```
   *Tip:* In local dev (`import.meta.env.DEV`), enable **Demo Mode (No API)** in the workspace to preview all 5 sample reports offline without using Gemini API quota. This toggle is automatically stripped from production builds.
4. **Typecheck, test, and build:**
   ```bash
   npm run typecheck
   npm test
   npm run build
   ```

---

## Chrome Extension (Plus Feature)

Users can download the extension directly from [https://scam-proof.vercel.app/about](https://scam-proof.vercel.app/about) (or `/scamproof-extension.zip`), or load the `extension/` folder directly:

1. Download and unzip `scamproof-extension.zip` (or use the repo's `extension/` directory).
2. Open `chrome://extensions` in Chrome and turn on **Developer mode**.
3. Click **Load unpacked** and select the extracted `scamproof-extension` folder.
4. Right-click selected text on any page and choose **Investigate with ScamProof**, or open the popup and click **Use Tab URL** (requests are sent directly to the ScamProof production API).
5. To remove (unload) it anytime, open `chrome://extensions` and click **Remove** on the ScamProof card.

---

## Vercel Deployment Checklist

1. Set `GEMINI_API_KEY` (and optional `ALLOWED_EXTENSION_ORIGIN`) in **Vercel Project Settings → Environment Variables** (Production & Preview).
2. Set a daily/RPM quota cap on `GEMINI_API_KEY` in Google AI Studio / Google Cloud.
3. Verify `vercel.json` `maxDuration: 30` matches your Vercel plan limit.
4. Verify after deploy:
   - `GET https://scam-proof.vercel.app/api/health` returns `{"ok":true}`.
   - `GET https://scam-proof.vercel.app/scamproof-extension.zip` downloads cleanly.
   - `GET https://scam-proof.vercel.app/favicon.svg` returns `200`.
   - `GEMINI_API_KEY` does not appear anywhere in `dist/assets/*.js`.
