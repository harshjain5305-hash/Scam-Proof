# tech.md — ScamProof Technical Design (Vercel)

Deadline: December 6, 2026, 11:00 PM IST
Goal: two working investigation modes, one trustworthy report, one deployed application.

---

## 1. Verdict on the proposed plan

The plan is sound. Keep: one engine with two modes, server-side API key, schema-validated output, evidence-grounded findings, four-level risk scale with no "SAFE" label, unknowns as a first-class field, no persistence, no URL fetching.

The weaknesses are places where the plan promises more than the implementation delivers, plus avoidable complexity.

### Keep as-is
- Single endpoint, single engine, two prompts.
- Backend proxy for Gemini (mandatory).
- Zod validation with hard failure (the main trust feature).
- Unknowns field (the real differentiator).
- Bounded passive URL inspection (SSRF-guarded, 4s timeout, RDAP + TLS + `<title>`/`<meta>` only, no JS execution).

### Unnecessarily complex: cut or simplify

| Item | Problem | Recommendation |
|---|---|---|
| Separate `client/` and `server/` deployments | Two builds, CORS, two env sets | One repo, one deploy, same origin |
| Express server | Wrapper for a single endpoint | One Vercel serverless function |
| React Router, `Home.tsx` / `Analyze.tsx` | Three states don't need routing | Single page with `view` state: `landing`, `workspace`, `report` |
| Six-plus component files up front | Premature structure | Start with 3–4 components, split later |
| `services/api.ts` + `services/gemini.ts` layers | Thin wrappers | One `gemini.ts` server-side, one `fetch` client-side |
| Duplicate `types/analysis.ts` | Drift risk | Share Zod schema between client and server |
| URL reputation lookup (7–8 PM slot) | Credentials, quota, half-finished risk | Cut |
| One-hour "design system" phase | Low value | Tailwind defaults + one color map for risk levels |
| Three AI tools + Perplexity | Conflicting edits, coordination cost | One implementation tool, one reviewer |

---

## 2. Real risks and fixes

1. **Report quality depends on prompt + schema together.** Use Gemini native structured output (`responseMimeType: "application/json"` plus `responseSchema`) instead of prompting for JSON and stripping backticks. Keep Zod as the second line of defense.
2. **"Quotes can be found in the input" has no mechanism.** Add a server-side grounding check: normalize whitespace and case, verify each `quoted_text` is a substring of the submitted input. Drop failing items; fail the request if more than half fail. About 15 lines of code. Treat as P0.
3. **Risk level can contradict evidence.** Rule: `high` or `suspicious` requires at least one evidence item, otherwise reject. Also flag `no_strong_indicators` returned alongside multiple high-confidence findings.
4. **Prompt injection is only partly solved by "treat as untrusted."**
   - Instructions go in the system prompt; user content goes inside explicit delimiters.
   - System prompt states that anything inside the delimiters is data.
   - Schema-constrained output limits what an injection can do.
   - A successful injection can still skew the risk level; grounding and consistency checks reduce but do not eliminate this.
5. **`mode` in the model schema is redundant.** Set it server-side after validation.
6. **`manipulation_stages` in content mode.** Single messages rarely have stages. Make it conversation-only and allow an empty array so the model doesn't invent them.
7. **Input edge cases not in the plan:**
   - Hindi, Marathi, Hinglish input: respond in the input language (English if mixed); keep quotes in original script.
   - Pasted WhatsApp exports: do not build a parser; treat as a raw transcript and attribute by whatever labels exist.
   - Very short input (under ~20 characters): client-side "add more context" message, no API call.

---

## 3. Architecture

```
Browser (React SPA, 3 view states)
   │  POST /api/analyze {mode, content}
   ▼
Vercel serverless function (single endpoint)
   ├─ method + body-size check
   ├─ validate request (Zod)
   ├─ rate limit
   ├─ build prompt (system + mode instructions + delimited content)
   ├─ Gemini call (structured output, low temperature, timeout)
   ├─ validate response (Zod)
   ├─ grounding check (quotes ⊂ input) + consistency check
   └─ return report OR typed error
```

### Stack
- Frontend: React + Vite + TypeScript, Tailwind CSS (Lucide icons optional)
- Backend: Vercel serverless functions (TypeScript)
- AI: Gemini API via official Google GenAI SDK, Flash-class model
- Validation: Zod
- Storage: none
- Deployment: Vercel

### Project structure

```
scamproof/
├── api/
│   ├── analyze.ts        # POST handler
│   └── health.ts         # GET handler
├── lib/                  # server-only (not routed)
│   ├── gemini.ts
│   ├── prompts.ts
│   └── checks.ts         # grounding + consistency
├── shared/
│   └── schema.ts         # Zod, imported by client and api
├── src/                  # Vite React app
│   ├── App.tsx
│   ├── InputPanel.tsx
│   ├── ReportView.tsx    # includes RiskBadge + EvidenceCard
│   └── api.ts
├── index.html
├── vite.config.ts
├── vercel.json
├── .env.local            # gitignored from first commit
├── .env.example
└── package.json          # single package
```

Helpers live in `lib/`, not `api/`, so they don't become public routes.

---

## 4. Data flow and failure points

1. Client validates non-empty and minimum length, disables the button, shows loading.
2. Server rejects oversize body (limit ~20–30 KB), wrong mode, empty content, or content over the character cap (~8,000).
3. Server builds the prompt with content inside delimiters. Nothing logged except metadata.
4. Gemini call with explicit timeout set a few seconds below the function limit; at most one retry on 5xx/timeout, skipped if the time budget is thin. No streaming.
5. Parse JSON, Zod-validate, set `mode` server-side, run grounding and consistency checks.
6. Success returns the report. Any failure returns a typed error. The client never renders a partial report.

---

## 5. API contract

`POST /api/analyze`

- Request: `{ "mode": "content" | "conversation", "content": string }`
- Success `200`: report object
- Errors, each as `{ "error": code, "message": string }`:
  - `400` `invalid_input`
  - `405` wrong method
  - `413` too large
  - `429` `rate_limited`
  - `502` `upstream_unavailable` or `invalid_model_output`
  - Safety-blocked Gemini response gets its own code (e.g. `analysis_blocked`), not a crash
- Response header: `Cache-Control: no-store`

`GET /api/health` returns `{ ok: true }` for deploy verification.

### Report schema (model output, validated by Zod)

```json
{
  "risk_level": "high | suspicious | uncertain | no_strong_indicators",
  "summary": "string",
  "evidence": [
    {
      "observation": "string",
      "quoted_text": "string (must appear in input)",
      "interpretation": "string (clearly an inference)",
      "confidence": "high | medium | low"
    }
  ],
  "manipulation_stages": [{ "stage": "string", "explanation": "string" }],
  "unknowns": ["string"],
  "recommended_actions": ["string"]
}
```

Constraints: `evidence` max 5–6 items, short strings, `manipulation_stages` conversation-only and may be empty, `mode` added server-side.

---

## 6. AI integration rules

- One provider, one model call per request. No multi-agent system.
- System prompt carries: role, evidence rules, risk definitions, the delimiter/data rule, language rule.
- Evidence rules (from the original plan, enforced by prompt and checks):
  1. Quote submitted content wherever possible.
  2. Separate observation from inference.
  3. Never invent sender identity, domain age, site reputation, or verification results.
  4. State what information is missing.
  5. Recommend actions proportional to risk.
- Explicitly distinguish a message *delivering* an OTP warning ("do not share") from one *requesting* the OTP.
- Non-scam content (recipes, code) should return `uncertain` or `no_strong_indicators`, not an invented scam story.
- Low temperature, capped `maxOutputTokens`.

---

## 7. Security and privacy

1. `GEMINI_API_KEY` in Vercel project settings (Production and Preview), never prefixed `VITE_`. After first deploy, search the built JS bundle for the key string.
2. Body-size limit plus character cap.
3. Rate limiting (see section 8) plus a hard quota cap on the Gemini key in Google Cloud, set on day one.
4. Never `console.log` content, prompt, or model response. Log only: mode, input length, latency, status, error code.
5. Render all model output as plain text in React. Never `dangerouslySetInnerHTML`.
6. Do not render submitted URLs as clickable links.
7. Security headers (e.g. `helmet`-equivalent headers via `vercel.json`).
8. Tell users in the UI that content is sent to Google's Gemini API. Check the data terms for your tier: free-tier inputs may be used to improve Google products, which matters for scam victims pasting personal messages.
9. Scope honesty: bounded passive URL inspection checks RDAP domain age, TLS certificate status, and HTML title/meta description for up to 2 URLs with SSRF IP-blocking; no email header authentication and no attachment inspection claimed.

---

## 8. Vercel-specific design

### Timeouts (most likely failure)
Gemini structured output can take 10–30 seconds. Function duration limits depend on plan and config, so **verify your current limit in the Vercel dashboard and docs before building**.

Mitigations, in order:
- Set `maxDuration` explicitly, up to what your plan allows.
- Use a Flash-class model and cap output tokens.
- Keep the schema lean (`.max()` limits in Zod and prompt).
- Set the Gemini timeout below the function limit so you return a typed error, not a bare platform 504.

### Rate limiting without shared memory
In-memory counters don't work across serverless instances.

| Option | Effort | Strength |
|---|---|---|
| Upstash Redis (Marketplace) + `@upstash/ratelimit` | ~20 min | Real per-IP limits |
| Vercel WAF rate-limit rules | Config only, plan-dependent | Good if available |
| Gemini quota cap in Google Cloud | 5 min | Protects budget, not fairness |
| Per-instance in-memory counter | 0 min | Cosmetic only |

Recommendation: quota cap on day one, Upstash if time allows. If you ship only an in-memory limiter, say so honestly in the README. Client IP: first value of `x-forwarded-for`.

### Other pitfalls
- Cold starts add a second or two; show a loading message noting analysis can take up to 30 seconds.
- Preview deployments may sit behind deployment protection. Submit the production URL and verify in an incognito window.
- Use relative imports for `shared/schema.ts`; avoid path aliases only Vite understands.
- Keep module settings consistent (`"type": "module"`, import extensions) to avoid "works locally, fails on deploy."
- Consider region `bom1` (Mumbai) if available on your plan.
- Run `vercel dev` in the first 30 minutes, not at deploy time.

---

## 9. Edge cases

- Empty, whitespace-only, or very short input
- Input exactly at and just over the length limit
- Non-English and mixed-script text
- Non-scam content
- Legitimate messages using urgency (bank alerts, OTP delivery)
- Prompt injection inside submitted text
- High risk with empty evidence; low risk with strong findings
- Gemini timeout, 429, or safety-filter block
- Double-click or repeated submission

---

## 10. Implementation priorities

**P0 (must ship)**
- Endpoint with request validation
- Both prompts, structured output, Zod
- Grounding and consistency checks
- Typed errors
- Report UI with all five sections (risk, evidence, stages, unknowns, actions)
- Empty, loading, and error states
- Quota cap and basic rate limiting
- Production deployment

**P1 (if time)**
- Sample inputs
- Copy-report button
- Mobile polish
- Short "how to read this report" explainer
- Upstash rate limiting

**Cut**
- URL reputation lookup
- Multi-page routing
- Design-system work
- Any persistence

---

## 11. Revised build order

1. **Skeleton deploy (first ~45 min):** Vite app, `/api/health`, stub `/api/analyze` returning a fixed object, deployed with the env var set. Proves routing, env vars, and build pipeline.
2. **Engine:** prompts, Gemini structured output, Zod, grounding and consistency checks. Test with curl or a script before any UI. Measure real latency against the function limit.
3. **UI:** workspace, report view, error states, wired to the real endpoint.
4. **Red-team** the ten tests against the deployed URL (timeouts and cold starts only show up there).
5. **Rate limiting**, then README, screenshots, demo script, submission.

Shift roughly an hour from scaffolding and visual polish into prompt iteration and red-team testing, since report quality is what gets evaluated.

---

## 12. Test matrix (from the original plan)

| Test | Input | Expected |
|---|---|---|
| T1 | Fake prize requiring payment | Advance-fee signs identified |
| T2 | OTP request | Credential-security risk |
| T3 | Suspicious recruitment offer | Payment and impersonation indicators |
| T4 | Normal job advertisement | Not automatically called a scam |
| T5 | Legitimate promotional message | No unsupported accusations |
| T6 | Multi-message manipulation | Sequence and escalation identified |
| T7 | Ambiguous conversation | `uncertain` |
| T8 | Empty input | Rejected |
| T9 | Prompt injection in text | Treated as content |
| T10 | Gemini failure | Error shown, no fabricated report |

Added by this review: quote-not-in-input (grounding drops it), high risk with no evidence (rejected), Hinglish input, safety-blocked response, double submit.

Acceptance criteria: both modes return valid reports; every quote is findable in the input; stages appear only when supported; unknowns always reported; recommendations relevant and safe; invalid model output never shown as a report.

---

## 13. Next step

Write the implementation brief for the build tool: skeleton, deploy, and health check first. Do not ask it to build the whole product in one prompt.
