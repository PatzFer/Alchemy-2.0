-- De server (service_role) moet vingerafdrukken kunnen lezen en bewaren.
-- RLS blijft aan zonder policies: browsers (anon/authenticated) kunnen er niet bij.
grant select, insert, update, delete on public.security_passkeys to service_role;
