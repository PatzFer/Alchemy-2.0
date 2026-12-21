-- Health Connect (Android): het Alchemy-telefoonappje stuurt weegschaal-, stappen- en
-- bewegingsrecords. Server-only tabellen (service-role), net als web push.
-- Records worden versleuteld bewaard (AES-256-GCM, eigenaar-gebonden) tot de app ze ophaalt.

create table if not exists public.health_devices (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  label text not null default 'Android',
  created_at timestamptz not null default timezone('utc', now()),
  last_seen_at timestamptz,
  revoked_at timestamptz
);
create index if not exists health_devices_owner_idx on public.health_devices(owner_id);

create table if not exists public.health_pairing_codes (
  code_hash text primary key check (code_hash ~ '^[0-9a-f]{64}$'),
  owner_id uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);
create index if not exists health_pairing_codes_owner_idx on public.health_pairing_codes(owner_id);

create table if not exists public.health_inbox (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  device_id uuid references public.health_devices(id) on delete set null,
  record_key text not null,
  payload jsonb not null,
  received_at timestamptz not null default timezone('utc', now()),
  unique (owner_id, record_key)
);
create index if not exists health_inbox_owner_idx on public.health_inbox(owner_id, received_at);

alter table public.health_devices enable row level security;
alter table public.health_pairing_codes enable row level security;
alter table public.health_inbox enable row level security;
revoke all on public.health_devices from anon, authenticated;
revoke all on public.health_pairing_codes from anon, authenticated;
revoke all on public.health_inbox from anon, authenticated;
grant select, insert, update, delete on public.health_devices to service_role;
grant select, insert, update, delete on public.health_pairing_codes to service_role;
grant select, insert, update, delete on public.health_inbox to service_role;
