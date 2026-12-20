-- Newer Supabase projects no longer grant table privileges to the API roles by default.
-- The Alchemy server reaches these tables only with the service-role key, after it has
-- verified the owner, so grant exactly what the server code uses and nothing more.

-- Durable app sessions: create on login, look up on every protected request,
-- touch activity and revoke on logout (server/supabaseDurableSessions.ts).
grant select, insert, update on public.security_sessions to service_role;

-- Security preferences are read directly; writes go through the
-- service-role-only save_alchemy_security_preferences RPC (security definer).
grant select on public.owner_profiles to service_role;

-- TRUNCATE bypasses row-level security, and no browser role needs it.
revoke truncate, references, trigger on public.owner_profiles from anon, authenticated;
revoke all on public.owner_profiles from anon;
