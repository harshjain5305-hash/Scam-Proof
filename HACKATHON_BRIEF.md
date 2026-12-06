# HACKATHON_BRIEF.md

## Project
ScamProof — AI Scam Intelligence

## Deadline
December 6, 2026 — 11:00 PM IST

## Approved Product Scope
Web application.

Two investigation modes, one shared engine and one report format:
1. Content investigation: one message, email, offer or pasted URL string.
2. Conversation investigation: multiple messages, with manipulation patterns and escalation.

## Product Differentiation
- Evidence-based scam assessment (every finding quotes the submitted text).
- Conversation-level social engineering analysis.
- Transparent uncertainty (explicit unknowns, an "uncertain" risk level).
- Actionable safety recommendations.
- No "SAFE" label. Absence of indicators is never presented as proof of legitimacy.

## Technology Stack
- Frontend: React + Vite + TypeScript
- Styling: Tailwind CSS (defaults plus one risk-level color map)
- Backend: Vercel serverless functions (TypeScript), no Express
- AI: Gemini API, Flash-class model, native structured output
- Validation: Zod (schema shared by client and server)
- Rate limiting: Gemini quota cap on day one; Upstash if time allows
- Deployment: Vercel, single repo, single deploy, same origin

## Architecture
React SPA (3 view states: landing, workspace, report)
-> POST /api/analyze (Vercel function)
-> Request validation -> Rate limit
-> Prompt with delimited, untrusted content
-> Gemini (structured output)
-> Zod validation -> Grounding check -> Consistency check
-> Structured investigation report OR typed error.

Never show a partial or unvalidated report.

## Repo Structure
```
api/analyze.ts, api/health.ts
lib/gemini.ts, lib/prompts.ts, lib/checks.ts
shared/schema.ts
src/ (App, InputPanel, ReportView, api)
vercel.json, package.json (single package)
```

## API
- POST /api/analyze: `{ mode: "content" | "conversation", content }`
- GET /api/health
- Typed errors: invalid_input (400), too large (413), rate_limited (429), upstream_unavailable / invalid_model_output (502), analysis_blocked.
- Cache-Control: no-store.

## P0
- Content investigation.
- Conversation investigation.
- Risk classification (high, suspicious, uncertain, no strong indicators).
- Evidence extraction with quoted text.
- Grounding check: every quote must appear in the input.
- Consistency check: high or suspicious requires evidence.
- Manipulation stages (conversation mode only, may be empty).
- Unknowns and uncertainty.
- Safety recommendations.
- Typed error handling and loading, empty and error states.
- Prompt-injection handling via delimiters and schema constraint.
- Quota cap, basic rate limiting, production deployment.

## P1
- Sample inputs.
- Copy-report button.
- Mobile polish.
- "How to read this report" explainer.
- Upstash per-IP rate limiting.

## P2 / Excluded
- Email header authentication and attachment inspection.
- Authentication.
- Community reporting.
- Browser extension.
- Real-time WhatsApp integration.
- WhatsApp export parser.
- Persistent user data.
- Multi-page routing, design-system work, multi-agent AI.

## Approved Scope Addition: Live URL Inspector
- Bounded passive URL inspection (up to 2 HTTP/HTTPS URLs per request, 4s timeout, run in parallel with Gemini):
  - Strict SSRF protection (DNS resolution check blocking loopback, private, link-local/cloud metadata, and CGNAT IPs).
  - Signals: RDAP domain age, TLS/SSL certificate status, and bounded HTML `<title>` / `<meta name="description">` (max 64 KB, no script execution).
  - Displayed in a separate "URL Technical Signals" panel with non-clickable URLs.

## Plus Feature: Chrome Extension & Informational Pages
- Manifest V3 Chrome Extension (`extension/`, packaged to `/scamproof-extension.zip`) locked to `https://scam-proof.vercel.app` with context-menu & active-tab URL support.
- About & Extension Download/Guide, Privacy Policy, collapsible FAQ, 404 Not Found page, and self-site check (`shared/selfCheck.ts`).

## Privacy and Security
- GEMINI_API_KEY server-side only, never prefixed VITE_; check the built bundle after deploy.
- No storage. Never log submitted content, prompts or model output; log metadata only.
- Treat submitted content as untrusted data. Render all output as plain text; submitted URLs are not clickable.
- Input limits: ~20-30 KB body, ~8,000 characters, minimum ~20 characters.
- UI states that content is sent to Google's Gemini API. Check data terms for the tier in use.
- Handle Hindi, Marathi and Hinglish: respond in the input language, keep quotes in original script.

## Risks to Verify Early
1. Vercel function duration limit versus real Gemini latency (check plan limit before building).
2. Preview deployments may sit behind deployment protection; submit the production URL.
3. Shared Zod schema imports and module settings working in both Vite and the functions.

## Test Plan
T1 fake prize, T2 OTP request, T3 recruitment offer, T4 normal job ad, T5 legitimate promotion, T6 multi-message escalation, T7 ambiguous conversation, T8 empty input, T9 prompt injection, T10 Gemini failure.
Additional: quote not in input, high risk with no evidence, Hinglish input, safety-blocked response, double submit.

## Schedule (IST, December 6)
1. Skeleton deploy: Vite app, /api/health, stub /api/analyze, env var set, live on Vercel.
2. Engine: prompts, structured output, Zod, grounding and consistency checks; test via curl; measure latency.
3. UI: workspace, report view, error states, wired to the real endpoint.
4. Red-team the ten tests against the deployed URL.
5. Rate limiting, README, screenshots, demo script.
6. Final QA, submit, verify confirmation. No new features in the last 30 minutes.

If behind schedule, cut visual polish and optional items before the working core.

## Tool Delegation
- Antigravity (or one chosen builder): file-level implementation.
- Gemini / AI Studio: prompt and structured-output experiments.
- Claude: architecture review, code review, bug analysis.
- Do not let multiple tools edit the same files at once.

## Current Status
Phase 4: Technical design complete (see tech.md), adjusted for Vercel serverless.
Phase 5: Awaiting implementation.

## Next Three Actions
1. Create the Vite + TypeScript project with /api/health and a stub /api/analyze; deploy to Vercel with GEMINI_API_KEY set; confirm the Vercel function duration limit.
2. Build the engine: Gemini structured output, Zod validation, grounding and consistency checks; test both modes via curl and record latency.
3. Build the workspace and report UI, then red-team on the deployed URL.

## Priority
Two working investigation modes, one trustworthy report, one deployed application. Nothing else takes priority.
