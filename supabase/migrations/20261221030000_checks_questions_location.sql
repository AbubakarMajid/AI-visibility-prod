-- Optional location: an empty city means "no location" (online businesses).
alter table public.businesses alter column city set default '';

-- One-off full reports from the Checker page: never tracked weekly and never
-- counted against the plan's tracked-business limit.
alter table public.businesses add column if not exists is_check boolean not null default false;

-- Owner-edited questions for weekly scans (array of strings, max 10).
alter table public.businesses add column if not exists custom_questions jsonb;

-- Fingerprint of the questions a scan asked, so the chart can mark the week they changed.
alter table public.scans add column if not exists questions_hash text;
alter table public.scans alter column question_set_id drop not null;
