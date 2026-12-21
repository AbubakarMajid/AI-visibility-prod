-- Finer source kinds so the report only suggests real listing opportunities:
-- community (Reddit, Quora, forums, GitHub lists), competitor (a rival's own
-- site) and other (hosting, app stores, docs: never a "get listed" task).
alter table public.scan_sources drop constraint if exists scan_sources_kind_check;
alter table public.scan_sources add constraint scan_sources_kind_check
  check (kind in ('directory', 'blog', 'community', 'social', 'competitor', 'other', 'site'));

-- How to get onto this page, written when the page is read (null if unknown).
alter table public.scan_sources add column if not exists how_to text;
