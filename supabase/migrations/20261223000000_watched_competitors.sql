-- Competitor watch: the competitors an owner follows for a tracked business.
-- Scores and head-to-head are worked out from stored answers, so nothing else is stored.
create table public.watched_competitors (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  domain text check (domain is null or char_length(domain) <= 253),
  created_at timestamptz not null default now()
);
create unique index watched_competitors_unique on public.watched_competitors (business_id, lower(name));
create index watched_competitors_business_idx on public.watched_competitors (business_id);

-- Only the server (service role) reads or writes this table.
alter table public.watched_competitors enable row level security;
revoke all on public.watched_competitors from anon, authenticated;
