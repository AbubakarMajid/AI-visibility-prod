-- Fix tracker: task_progress gains a state (to do is "no row"), when work
-- started, and the score at the moment a fix was marked done, so the page can
-- show "score since you marked it done". Existing rows were ticks, so "done".
alter table public.task_progress
  add column if not exists status text not null default 'done'
    check (status in ('in_progress', 'done', 'skipped')),
  add column if not exists started_at timestamptz,
  add column if not exists score_at_done int,
  add column if not exists updated_at timestamptz not null default now();

alter table public.task_progress alter column done_at drop not null;
