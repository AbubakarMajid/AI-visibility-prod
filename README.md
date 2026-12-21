# AI Visibility Report

Local business owners enter their website and city. The app asks ChatGPT and Gemini the questions their customers ask, then shows the visibility score, who gets recommended instead, the raw answers, and copy-ready fixes. Paid plans re-check every week.

## How it works

1. **Free check** (`/` → `/scan/:id` → `/r/:id`): fetch the site, infer the name, category, aliases and phone, and show a non-blocking inline confirm. Then ask 6 questions on each of 2 engines (12 answers). The results show the score, competitors, 2 raw answers and a blurred paywall.
2. **Unlock**: sign in with a Supabase magic link or Google, then the Paddle overlay checkout. The success callback only shows "Confirming your payment". **Access changes only in the webhook.**
3. **Full report** (`/app/b/:id`): 10 questions on each engine (20 answers), competitors, cited sources (the top 5 fetched to check whether they list you), website checks, a fix pack (JSON-LD, FAQ, Google profile text, llms.txt, listing copy, review request, pitch email) and 5 weekly tasks.
4. **Tracking** (`/app`): a daily Vercel Cron re-scans businesses whose week is up, diffs each scan against the previous one, and emails alerts through Resend.

### Score

```
score = round(100 × answers that mention the business by name OR link its domain ÷ answers returned)
```

`mentioned` and `linked` come from deterministic string checks: normalised name plus aliases with generic suffixes stripped, and the domain in the text or the citations. The extraction model only supplies the ranked list of businesses. When the model and the string checks disagree, the string checks win and the disagreement is stored on the answer. Failed answers are left out of the denominator, and the scan is marked `partial`. Bands: 0–24 Low, 25–49 Some, 50–74 Good, 75+ Strong. The website link rate is shown separately. Every score is labelled "estimated from live AI answers".

## Stack

Next.js 16 (App Router, TypeScript, Tailwind 4) on Vercel · Supabase Postgres + Auth · OpenAI Responses API with `web_search` · Gemini with `google_search` grounding · Paddle Billing (sandbox, overlay) · Resend · Vercel Cron · zod · vitest.

```
app/                 pages + API routes
lib/engines/         ask(question, location) -> RawAnswer, one per engine
lib/pipeline/        resolve-business, questions, run-answers, extract, match, score, rollup,
                     site-audit, site-rules, fix-pack, tasks, diff, report, create-scan
lib/paddle*.ts       server client, webhook handler (pure, tested), Supabase-backed store
supabase/migrations/ schema, RLS, claim_answers(), bump_counter(), user_plan view
tests/               matching, score, rollups, site rules, tasks/diff, replayed webhook
```

## Setup

1. `pnpm install`
2. Copy `.env.example` to `.env.local` and fill in every variable (see below).
3. **Supabase:** create a project, then run `npx supabase link --project-ref <ref>` and `npx supabase db push`.
   - Auth → URL configuration: add `<SITE_URL>/auth/callback` for localhost and production.
   - Enable the Google provider (optional).
   - Set custom SMTP to Resend, so magic links don't hit Supabase's default rate limit.
4. **Paddle sandbox:**
   - Create one product with 3 prices (Pro $12/mo, Pro $120/yr, Agency $49/mo) and put the `pri_…` ids in env.
   - Create a client-side token and an API key.
   - Add a notification destination for `<SITE_URL>/api/webhooks/paddle` with `subscription.*` and `transaction.payment_failed`, and copy its secret.
   - Set a default payment link under Checkout settings pointing at the deployed domain.
5. `pnpm dev`, then run `pnpm test`, `pnpm typecheck` and `pnpm lint`.
6. Deploy to Vercel and set the same env vars. Vercel sends `CRON_SECRET` as a bearer token to `/api/cron/weekly` (daily at 03:00 UTC, `vercel.json`).

| Variable | What |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Public origin, used for auth and checkout redirects |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Supabase |
| `OPENAI_API_KEY`, `OPENAI_ANSWER_MODEL`, `OPENAI_EXTRACT_MODEL` | Answering model (needs `web_search`) and small extraction model |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Gemini with Search grounding (AI Studio key) |
| `GOOGLE_CLOUD_PROJECT`, `GOOGLE_CLOUD_LOCATION`, `GOOGLE_VERTEX_CREDENTIALS` | Optional: run Gemini on Vertex AI instead of the API key. Credentials are the service-account JSON, base64-encoded. When the project is set, Vertex is used. |
| `ENABLED_ENGINES` | Engines new scans ask (`chatgpt,gemini`). Set to `chatgpt` while the Gemini key has no billing; reports then show Gemini as “not connected” and score on ChatGPT only. |
| `NEXT_PUBLIC_PADDLE_ENV`, `NEXT_PUBLIC_PADDLE_CLIENT_TOKEN`, `PADDLE_API_KEY`, `PADDLE_WEBHOOK_SECRET` | Paddle |
| `NEXT_PUBLIC_PADDLE_PRICE_PRO_MONTHLY`, `…_PRO_YEARLY`, `…_AGENCY_MONTHLY` | Price ids |
| `RESEND_API_KEY`, `ALERTS_FROM_EMAIL` | Weekly alert emails |
| `CRON_SECRET` | Bearer for `/api/cron/weekly` (16+ chars) |
| `MAX_ENGINE_CALLS_PER_DAY` | Hard daily cap on engine calls. When it's hit, new free checks show "busy" |
| `ADMIN_EMAILS` | Comma-separated. Admin accounts skip every limit without a subscription: Agency features with 50 business slots, unlimited Checker and question re-scans, no free-check daily limit, weekly scans kept, and "Re-scan now" on reports. The daily engine-call cap (`MAX_ENGINE_CALLS_PER_DAY`) still applies. |

## Decisions not covered by the plan

- **Next 16 conventions:** `middleware.ts` is now `proxy.ts`. `cacheComponents` is off, because every page is per-request (cookies, auth, live scan state) and the plain dynamic model is simpler.
- **Concurrency:** answers are claimed with `FOR UPDATE SKIP LOCKED` (`claim_answers`), so the scan page loop, the post-webhook `after()` run and the cron never work the same row. Rows stuck in `running` for over 90 s are reclaimed. The retry for a failed answer happens on the next call, not inline, so no call can exceed `maxDuration`. Roll-up is leased with `scans.finalizing_at`.
- **Late name edits:** finalize re-runs the string checks with the current name and aliases, so an edit made in the inline confirm after the first batch still counts.
- **24 h cache for a different visitor:** the recent free scan is copied to a new business row owned by the new visitor's anon cookie. There are no engine calls, and it doesn't count against limits.
- **Downgrades:** when tracked businesses exceed the new limit, all are paused (`tracking_paused`). My businesses asks which to keep. An upgrade resumes them all.
- **Copy:** the design's FAQ said questions are repeated. Per the plan each question is asked once per engine, so the copy now says "the same questions every week".
- **Optional location:** the location field can be left blank. Questions are then written without any place (no "near me", hours or landmarks), ChatGPT searches without a user location, and the fix pack's JSON-LD drops the address.
- **Editable questions:** each tracked business has a Questions page (all questions, how each engine is asked, last result per question). Owners can edit 3–10 questions; saving starts a fresh full scan right away (3 per business per day, unlimited for admins). The chart marks the week questions changed, so a jump isn't read as progress.
- **Review before asking:** scans the user starts (free check, Checker, adding a business) wait with `scans.approved_at` null. The user reads and can reword the questions, then `POST /api/scans/:id/approve` starts them. Nothing is sent to an engine before that. Weekly re-scans, the post-payment scan and scans after editing questions start on their own. A first full scan keeps matching answers from a free check under 24 h old and asks only the rest.
- **Checker:** Pro gets 15 and Agency 25 extra full reports a month on any website, separate from the weekly tracked businesses. Checks are one-off businesses (`is_check`) that never count toward the plan's business limit and are never re-scanned. This replaces Agency's "prospect checks".
- **Delete account** (drawn on Billing) isn't built. Use the Supabase dashboard.

## Cut (and why)

- Perplexity, Claude and Grok are shown as "coming soon".
- No shareable public report link, white-label PDF or team seats.
- No Google Places lookup. The phone check compares the site against phone numbers quoted in AI answers.
- No admin panel. Use the Supabase dashboard.
- Review counts in tasks: without Places data we don't claim numbers.

## Known limits

- AI answers vary by run and by person. The score is an estimate, and the weekly trend carries the signal.
- SSRF guard: http(s) only, public IPs checked after DNS on every redirect hop (max 3), and a 2 MB body cap. A DNS-rebinding window between check and connect remains.
- Gemini citation URLs are redirect links. Grouping uses the chunk's title/domain, and only the top 5 are resolved.
