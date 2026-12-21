-- user_plan read auth.users, which service_role can't select, so every plan
-- lookup failed. Build it from subscriptions alone: one row per user with a
-- live subscription; no row means free (every caller already treats it so).
drop view if exists public.user_plan;

create view public.user_plan with (security_invoker = true) as
select distinct on (s.user_id)
       s.user_id,
       s.plan,
       case s.plan when 'agency' then 5 when 'pro' then 1 else 0 end as business_limit,
       s.status,
       s.interval,
       s.paddle_subscription_id,
       s.paddle_customer_id
  from public.subscriptions s
 where s.user_id is not null
   and s.status in ('active', 'trialing', 'past_due')
 order by s.user_id, s.updated_at desc;
