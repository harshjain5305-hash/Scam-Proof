# ScamProof — AI Scam Intelligence

Evidence-grounded scam and social-engineering analysis web application built with React, Vite, TypeScript, Tailwind CSS, Zod, and Vercel serverless functions powered by the Google GenAI SDK (`@google/genai`).

## Features

- **Two investigation modes, one shared engine:**
  - **Content investigation**: Single message, email, job offer, or pasted URL string.
  - **Conversation investigation**: Multi-message transcript with social-engineering manipulation stages.
- **Four-level risk scale (no "SAFE" label):** `high`, `suspicious`, `uncertain`, `no_strong_indicators`. Absence of indicators is never presented as proof of legitimacy.
- **Server-side verification:**
  - Gemini native structured output (`responseMimeType: "application/json"` + `responseJsonSchema`) validated against a shared Zod schema (`shared/schema.ts`).
  - **Grounding check (`lib/checks.ts`)**: Normalizes Unicode NFC, whitespace, and case to confirm every `quoted_text` is a substring of the submitted input. Drops ungrounded items and fails the request (`invalid_model_output`) if more than half fail.
  - **Consistency check (`lib/checks.ts`)**: Rejects `high` or `suspicious` reports without grounded evidence, and rejects `no_strong_indicators` paired with multiple high-confidence findings.
- **Prompt injection & privacy safeguards:**
  - Untrusted input is wrapped in explicit delimiters (`<<<UNTRUSTED_USER_CONTENT_START>>> ... <<<UNTRUSTED_USER_CONTENT_END>>>`) with boundary marker neutralization.
  - No persistence or database; logs emit request metadata only (mode, input length, latency, status, error code).
  - Model output renders as plain text; submitted URLs are never rendered as clickable links.
  - **Live URL Inspector (`lib/urlInspector.ts`)**: Passively inspects up to `2` detected HTTP(S) URLs in parallel with Gemini (`4s` timeout, SSRF IP-blocklist) for RDAP domain age, TLS/SSL certificate status, and HTML `<title>` / `<meta name="description">`.

## Local Development

1. Install dependencies:
   ```bash
   npm install
   ```
2. Create `.env.local` (gitignored) from `.env.example`:
   ```bash
   GEMINI_API_KEY=your_actual_gemini_api_key
   ```
   Optional: override the Flash model with `GEMINI_MODEL=gemini-3.5-flash-lite`.
3. Start the local dev server (includes a Vite dev middleware bridge for `/api/health` and `/api/analyze`):
   ```bash
   npm run dev
   ```
4. Run typecheck, tests, and production build:
   ```bash
   npm run typecheck
   npm test
   npm run build
   ```

## Rate Limiting & Quota Notes

- **Per-IP rate limiting (`lib/checks.ts`):** Currently implemented as a per-instance in-memory sliding-window limiter (`15` requests per `60` seconds per client IP from `x-forwarded-for`). On serverless platforms like Vercel, in-memory counters are not shared across warm instances and reset on cold starts. For multi-instance production enforcement, configure Vercel WAF rate-limiting rules or add Upstash Redis (`@upstash/ratelimit`).
- **Gemini API quota cap:** Set a hard daily/per-minute quota cap on `GEMINI_API_KEY` in Google Cloud / Google AI Studio before exposing a public URL.
- **Vercel function duration:** `vercel.json` sets `maxDuration: 30` for `api/analyze.ts` (and `lib/gemini.ts` enforces a `24s` total budget with `17s` first-attempt timeout). Verify that your Vercel plan allows `maxDuration: 30` (or adjust to match your plan limit).

## Deployment (Vercel)

1. Connect this repository to a Vercel project (single repo, same-origin deploy).
2. Add `GEMINI_API_KEY` in Vercel Project Settings -> Environment Variables (Production and Preview). Never prefix it with `VITE_`.
3. Deploy to production and verify:
   - `GET /api/health` returns `{"ok":true}`.
   - The built frontend bundle (`dist/assets/*.js`) does not contain `GEMINI_API_KEY`.

## Chrome Extension (Plus Feature)

A lightweight Manifest V3 Chrome Extension is included in [extension/](file:///d:/ScamProof%20—%20AI%20Scam%20Intelligence/extension/manifest.json) wrapping `POST /api/analyze`:

1. Open `chrome://extensions` in Chrome and enable **Developer mode**.
2. Click **Load unpacked** and select the `extension/` folder.
3. Highlight suspicious text on any webpage and right-click **Investigate with ScamProof**, or open the extension popup and click **Use Tab URL**.
4. Click **API URL** in the extension header to switch between `http://localhost:5173` and your deployed Vercel URL.
