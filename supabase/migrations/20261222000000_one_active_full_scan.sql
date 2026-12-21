-- At most one queued/running full scan per business. Paddle sends
-- subscription.created and .activated together; without this both could
-- start a full scan (check-then-insert race).
create unique index if not exists scans_one_active_full_idx
  on public.scans (business_id)
  where kind = 'full' and status in ('queued', 'running');
