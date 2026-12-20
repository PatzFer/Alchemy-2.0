-- Alchemy: bounded, encrypted snapshot history.
-- App state is stored only as an AES-256-GCM envelope produced by the server.
-- This function keeps the newest p_keep revisions per owner so autosaves do not grow forever.

create or replace function public.prune_app_state_snapshots(
  p_owner_id uuid,
  p_keep integer
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  removed integer;
begin
  if p_owner_id is null then
    raise exception 'owner id is required';
  end if;
  if p_keep is null or p_keep < 5 or p_keep > 500 then
    raise exception 'keep must be between 5 and 500';
  end if;

  delete from public.app_state_snapshots as snapshot
   where snapshot.owner_id = p_owner_id
     and snapshot.revision <= (
       select coalesce(pg_catalog.max(s2.revision), 0) - p_keep
         from public.app_state_snapshots as s2
        where s2.owner_id = p_owner_id
     );
  get diagnostics removed = row_count;
  return removed;
end;
$$;

revoke all on function public.prune_app_state_snapshots(uuid, integer)
  from public, anon, authenticated;
grant execute on function public.prune_app_state_snapshots(uuid, integer)
  to service_role;
