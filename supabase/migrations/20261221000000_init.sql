-- AI Visibility Report: initial schema.
-- Every write goes through server code with the service-role key.
-- RLS only grants owners read access.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  alert_score_drop boolean not null default true,
  alert_new_competitor boolean not null default true,
  alert_weekly_summary boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- businesses
-- ---------------------------------------------------------------------------
create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users (id) on delete set null,
  anon_token text,
  website text,
  domain text,
  name text not null,
  aliases text[] not null default '{}',
  category text not null default 'other',
  services text[] not null default '{}',
  phone text,
  city text not null,
  region text,
  country text,
  site_facts jsonb,               -- what resolve-business read from the site
  tracked boolean not null default false,
  tracking_paused boolean not null default false, -- set on downgrade over the limit
  next_scan_at timestamptz,
  created_at timestamptz not null default now()
);
create index businesses_owner_idx on public.businesses (owner_id);
create index businesses_anon_idx on public.businesses (anon_token) where owner_id is null;
create index businesses_next_scan_idx on public.businesses (next_scan_at) where tracked;
create index businesses_domain_city_idx on public.businesses (domain, lower(city));

-- ---------------------------------------------------------------------------
-- question_sets: one per category + city, reused every week
-- ---------------------------------------------------------------------------
create table public.question_sets (
  id uuid primary key default gen_random_uuid(),
  category text not null,
  city_key text not null,
  questions jsonb not null,       -- 10 items; first 6 are the free set
  created_at timestamptz not null default now(),
  unique (category, city_key)
);

-- ---------------------------------------------------------------------------
-- scans
-- ---------------------------------------------------------------------------
create table public.scans (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  question_set_id uuid references public.question_sets (id),
  kind text not null check (kind in ('free', 'full')),
  status text not null default 'queued'
    check (status in ('queued', 'running', 'done', 'partial', 'failed')),
  total int not null default 0,
  completed int not null default 0,
  score int,
  mentions int,
  links int,
  answered int,
  error text,
  finalizing_at timestamptz,      -- lease so only one worker rolls up a scan
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now()
);
create index scans_business_created_idx on public.scans (business_id, created_at desc);

-- ---------------------------------------------------------------------------
-- answers: one engine x question x run
-- ---------------------------------------------------------------------------
create table public.answers (
  id uuid primary key default gen_random_uuid(),
  scan_id uuid not null references public.scans (id) on delete cascade,
  engine text not null check (engine in ('chatgpt', 'gemini')),
  question_no int not null,
  question text not null,
  run_no int not null default 1,
  status text not null default 'pending'
    check (status in ('pending', 'running', 'done', 'failed')),
  attempts int not null default 0,
  claimed_at timestamptz,
  text text,
  citations jsonb not null default '[]',
  mentioned boolean,
  linked boolean,
  rank int,
  businesses jsonb not null default '[]',
  disagreement jsonb,             -- extractor vs string-match mismatch, for debugging
  error text,
  latency_ms int,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index answers_scan_status_idx on public.answers (scan_id, status);

-- ---------------------------------------------------------------------------
-- roll-ups
-- ---------------------------------------------------------------------------
create table public.scan_competitors (
  id uuid primary key default gen_random_uuid(),
  scan_id uuid not null references public.scans (id) on delete cascade,
  name text not null,
  domain text,
  count int not null,
  best_rank int
);
create index scan_competitors_scan_idx on public.scan_competitors (scan_id);

create table public.scan_sources (
  id uuid primary key default gen_random_uuid(),
  scan_id uuid not null references public.scans (id) on delete cascade,
  domain text not null,
  top_url text,
  title text,
  count int not null,
  lists_you boolean,
  kind text not null default 'site' check (kind in ('directory', 'blog', 'social', 'site'))
);
create index scan_sources_scan_idx on public.scan_sources (scan_id);

create table public.reports (
  scan_id uuid primary key references public.scans (id) on delete cascade,
  site_checks jsonb not null default '[]',
  fix_pack jsonb,
  tasks jsonb not null default '[]',
  changes jsonb,
  alerted_at timestamptz,         -- weekly alert email sent (once per scan)
  created_at timestamptz not null default now()
);

create table public.task_progress (
  business_id uuid not null references public.businesses (id) on delete cascade,
  task_key text not null,
  done_at timestamptz not null default now(),
  primary key (business_id, task_key)
);

-- ---------------------------------------------------------------------------
-- payments
-- ---------------------------------------------------------------------------
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  paddle_subscription_id text not null unique,
  paddle_customer_id text,
  plan text not null check (plan in ('pro', 'agency')),
  interval text check (interval in ('month', 'year')),
  status text not null,           -- active, trialing, past_due, paused, canceled
  current_period_end timestamptz,
  scheduled_cancel_at timestamptz,
  payment_failed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index subscriptions_user_idx on public.subscriptions (user_id, updated_at desc);

create table public.paddle_events (
  event_id text primary key,
  type text not null,
  payload jsonb not null,
  processed_at timestamptz not null default now()
);

create table public.usage_counters (
  key text primary key,
  count int not null default 0,
  updated_at timestamptz not null default now()
);

-- Atomic counter bump; returns the new value.
create or replace function public.bump_counter(p_key text, p_by int default 1)
returns int language sql as $$
  insert into public.usage_counters (key, count) values (p_key, p_by)
  on conflict (key) do update set count = public.usage_counters.count + p_by, updated_at = now()
  returning count;
$$;

-- Claim up to p_limit answers for a worker. Rows stuck in 'running' for more
-- than 90 s (a killed function) are reclaimed. SKIP LOCKED keeps the scan page
-- loop and the cron from working the same row.
create or replace function public.claim_answers(p_scan_id uuid, p_limit int)
returns setof public.answers language sql as $$
  update public.answers a
     set status = 'running', claimed_at = now(), attempts = a.attempts + 1
   where a.id in (
     select id from public.answers
      where scan_id = p_scan_id
        and (status = 'pending' or (status = 'running' and claimed_at < now() - interval '90 seconds'))
      order by question_no, engine
      limit p_limit
      for update skip locked
   )
  returning a.*;
$$;

-- ---------------------------------------------------------------------------
-- entitlement view
-- ---------------------------------------------------------------------------
create or replace view public.user_plan with (security_invoker = true) as
select u.id as user_id,
       coalesce(s.plan, 'free') as plan,
       case s.plan when 'agency' then 5 when 'pro' then 1 else 0 end as business_limit,
       s.status,
       s.interval,
       s.paddle_subscription_id,
       s.paddle_customer_id
  from auth.users u
  left join lateral (
    select * from public.subscriptions
     where user_id = u.id and status in ('active', 'trialing', 'past_due')
     order by updated_at desc
     limit 1
  ) s on true;

-- ---------------------------------------------------------------------------
-- RLS: owners can read; nobody writes from the client
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.businesses enable row level security;
alter table public.question_sets enable row level security;
alter table public.scans enable row level security;
alter table public.answers enable row level security;
alter table public.scan_competitors enable row level security;
alter table public.scan_sources enable row level security;
alter table public.reports enable row level security;
alter table public.task_progress enable row level security;
alter table public.subscriptions enable row level security;
alter table public.paddle_events enable row level security;
alter table public.usage_counters enable row level security;

create policy "own profile" on public.profiles for select using (id = auth.uid());
create policy "own businesses" on public.businesses for select using (owner_id = auth.uid());
create policy "own subscriptions" on public.subscriptions for select using (user_id = auth.uid());
create policy "own scans" on public.scans for select using (
  exists (select 1 from public.businesses b where b.id = business_id and b.owner_id = auth.uid()));
create policy "own answers" on public.answers for select using (
  exists (select 1 from public.scans s join public.businesses b on b.id = s.business_id
           where s.id = scan_id and b.owner_id = auth.uid()));
create policy "own competitors" on public.scan_competitors for select using (
  exists (select 1 from public.scans s join public.businesses b on b.id = s.business_id
           where s.id = scan_id and b.owner_id = auth.uid()));
create policy "own sources" on public.scan_sources for select using (
  exists (select 1 from public.scans s join public.businesses b on b.id = s.business_id
           where s.id = scan_id and b.owner_id = auth.uid()));
create policy "own reports" on public.reports for select using (
  exists (select 1 from public.scans s join public.businesses b on b.id = s.business_id
           where s.id = scan_id and b.owner_id = auth.uid()));
create policy "own task progress" on public.task_progress for select using (
  exists (select 1 from public.businesses b where b.id = business_id and b.owner_id = auth.uid()));
-- question_sets, paddle_events, usage_counters: no policies, service role only.

revoke execute on function public.bump_counter(text, int) from public, anon, authenticated;
revoke execute on function public.claim_answers(uuid, int) from public, anon, authenticated;
