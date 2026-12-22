-- Hoeveel keer per maand de sterkere AI (Claude Sonnet) gebruikt werd, zodat de app onder het budget blijft.
create table if not exists public.ai_usage_monthly (
  month text primary key check (month ~ '^\d{4}-\d{2}$'),
  strategy_calls integer not null default 0 check (strategy_calls >= 0),
  updated_at timestamptz not null default now()
);
alter table public.ai_usage_monthly enable row level security;
revoke all on public.ai_usage_monthly from anon, authenticated;
grant select, insert, update on public.ai_usage_monthly to service_role;
