-- Reusable results of repeatable AI calls (answer extraction, page verdicts,
-- business reading, fix pack). The key is a hash of model + prompt + schema +
-- input, so a changed prompt or input never reads an old result.
create table public.llm_cache (
  key text primary key,
  name text not null,              -- which step, e.g. "recommended_businesses"
  model text not null,
  output jsonb not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index llm_cache_expires_at_idx on public.llm_cache (expires_at);

alter table public.llm_cache enable row level security;
-- No policies: service role only.
revoke all on public.llm_cache from anon, authenticated;
