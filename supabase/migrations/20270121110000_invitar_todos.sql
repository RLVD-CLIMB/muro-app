-- Invitar lo puede hacer cualquiera con cuenta, también con «Pedir código» encendido (decisión del 2026-12-25).
-- Lo demás no cambia: una persona por enlace, 7 días, 20 al día; de quien no es el principal se entra sin ninguna pared.
create or replace function private.invite_alive(i public.app_invites) returns boolean
language sql stable security definer set search_path = '' as $$
  select i.used_at is null and i.expires_at >= now()
$$;

create or replace function public.create_app_invite() returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not private.is_owner() and not private.is_member() then
    raise exception 'Ahora no puedes invitar' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('app_invite:' || me, 0));
  delete from public.app_invites i where i.created_by = me and i.used_at is null and i.expires_at < now();
  if (select count(*) from public.app_invites i where i.created_by = me and i.created_at > now() - interval '1 day')
     >= (case when private.is_owner() then 100 else 20 end) then
    raise exception 'Has creado muchos enlaces hoy. Sigue mañana';
  end if;
  insert into public.app_invites (token_hash, created_by) values (private.invite_hash(token), me);
  return token;
end $$;
