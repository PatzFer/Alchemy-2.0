-- Phone notifications (web push). Server-only tables: reached with the service-role key
-- after the owner session is verified. No browser role gets access.

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://'),
  p256dh text not null,
  auth text not null,
  time_zone text not null default 'Europe/Brussels',
  user_agent text,
  created_at timestamptz not null default timezone('utc', now()),
  last_success_at timestamptz,
  failure_count integer not null default 0
);

create index if not exists push_subscriptions_owner_idx on public.push_subscriptions(owner_id);

-- What was sent, so the daily maximum and "never twice" hold across devices and restarts.
create table if not exists public.push_deliveries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  kind text not null,
  dedupe_key text not null,
  local_date date not null,
  sent_at timestamptz not null default timezone('utc', now()),
  unique (owner_id, dedupe_key)
);

create index if not exists push_deliveries_owner_date_idx on public.push_deliveries(owner_id, local_date desc);

alter table public.push_subscriptions enable row level security;
alter table public.push_deliveries enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;
revoke all on public.push_deliveries from anon, authenticated;
grant select, insert, update, delete on public.push_subscriptions to service_role;
grant select, insert, delete on public.push_deliveries to service_role;

-- Hourly wake-up during the day (06–20 UTC = 07/08–21/22 in Belgium). The server
-- decides per tick whether anything is worth sending (quiet hours, max per day).
-- The shared secret lives in Supabase Vault as 'alchemy_push_tick_secret' (set
-- separately, never in this file) and on Render as PUSH_TICK_SECRET.
create extension if not exists pg_net;
create extension if not exists pg_cron;

select cron.unschedule('alchemy-push-tick')
where exists (select 1 from cron.job where jobname = 'alchemy-push-tick');

select cron.schedule(
  'alchemy-push-tick',
  '0 6-20 * * *',
  $cron$
  select net.http_post(
    url := 'https://alchemy-2-0.onrender.com/api/push/tick',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-push-tick-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'alchemy_push_tick_secret' limit 1)
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
  $cron$
);
