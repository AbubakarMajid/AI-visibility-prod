-- "Where you should be listed": foundation listings + top sites for the niche.

-- Per-report results (foundation and niche rows with Listed / Not found / Couldn't check).
alter table public.reports add column if not exists listings jsonb;

-- A short, stable niche label for online businesses ("ai essay writing tools"),
-- set on the first full report so citation counts group consistently.
alter table public.businesses add column if not exists niche text;

-- How often AI cites each site for a niche, summed over every full scan in it.
create table if not exists public.niche_sources (
  niche_key text not null,
  domain text not null,
  url text,
  title text,
  kind text not null,
  citations int not null default 0,
  scans int not null default 0,
  updated_at timestamptz not null default now(),
  primary key (niche_key, domain)
);
alter table public.niche_sources enable row level security; -- server only (service role)

-- Add one scan's cited sites: p_rows = [{domain, url, title, kind, count}].
create or replace function public.bump_niche_sources(p_niche text, p_rows jsonb)
returns void
language sql
set search_path = public
as $$
  insert into public.niche_sources (niche_key, domain, url, title, kind, citations, scans)
  select p_niche, r->>'domain', r->>'url', r->>'title', r->>'kind', coalesce((r->>'count')::int, 1), 1
  from jsonb_array_elements(p_rows) r
  where coalesce(r->>'domain', '') <> ''
  on conflict (niche_key, domain) do update
    set citations = public.niche_sources.citations + excluded.citations,
        scans = public.niche_sources.scans + 1,
        url = coalesce(excluded.url, public.niche_sources.url),
        title = coalesce(excluded.title, public.niche_sources.title),
        kind = excluded.kind,
        updated_at = now();
$$;
revoke execute on function public.bump_niche_sources(text, jsonb) from public, anon, authenticated;

-- Listings run after the report is saved (triggered by the report page), leased so one worker does it.
alter table public.reports add column if not exists listings_started_at timestamptz;
