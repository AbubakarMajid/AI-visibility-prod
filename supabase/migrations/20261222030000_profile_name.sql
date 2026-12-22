-- Display name shown on the Settings page and in the header avatar.
alter table public.profiles add column if not exists full_name text;
