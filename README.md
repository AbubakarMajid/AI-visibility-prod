# Shortlisted

_An AI visibility report: see whether ChatGPT and Gemini recommend your business, who they recommend instead, and the fixes that change it._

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