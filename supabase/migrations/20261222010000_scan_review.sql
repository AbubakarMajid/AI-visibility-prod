-- Scans the user starts wait for them to review the questions before any
-- engine call. NULL = waiting for review; existing and automatic scans are
-- approved at creation (default now()).
alter table public.scans add column if not exists approved_at timestamptz default now();
