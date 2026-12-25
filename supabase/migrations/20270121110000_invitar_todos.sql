-- Invitar lo puede hacer cualquiera con cuenta, también con «Pedir código» encendido (decisión del 2026-12-25).
-- El principal y quien lleva un rocódromo eligen: a la app, sin ninguna pared, o a un rocódromo, con las que tenga montadas.
-- Sigue igual: una persona por enlace, 7 días, 20 al día (100 el principal).
alter table public.app_invites add column site_id uuid references public.sites (id) on delete cascade;
create index app_invites_site on public.app_invites (site_id);
-- Los enlaces que el principal ya mandó prometían la pared del grupo
update public.app_invites i set site_id = private.home_site()
 where i.used_at is null and exists (select 1 from public.profiles p where p.id = i.created_by and p.is_owner);

-- Como manages_site, pero de cualquier persona: el enlace se abre cuando quien invitó no está
create function private.invites_to(u uuid, s uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.sites t where t.id = s and t.status = 'aprobado')
     and exists (select 1 from public.wall_versions w where w.site_id = s and w.is_active and w.published_at is not null)
     and (exists (select 1 from public.profiles p where p.id = u and (p.is_owner or p.is_admin))
       or (exists (select 1 from public.site_admins a where a.site_id = s and a.user_id = u)
           and exists (select 1 from public.subscriptions x where x.user_id = u and 'sitio' = any (x.plans))))
$$;
revoke all on function private.invites_to(uuid, uuid) from public;

create or replace function private.invite_alive(i public.app_invites) returns boolean
language sql stable security definer set search_path = '' as $$
  select i.used_at is null and i.expires_at >= now() and (i.site_id is null or private.invites_to(i.created_by, i.site_id))
$$;

-- Los rocódromos a los que puede invitar quien pregunta
create function public.invite_sites() returns table (id uuid, name text)
language sql stable security definer set search_path = '' as $$
  select t.id, t.name from public.sites t where private.invites_to(auth.uid(), t.id) order by lower(t.name)
$$;

drop function public.create_app_invite();
create function public.create_app_invite(site uuid default null) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not private.is_owner() and not private.is_member() then
    raise exception 'Ahora no puedes invitar' using errcode = '42501';
  end if;
  if create_app_invite.site is not null and not private.invites_to(me, create_app_invite.site) then
    raise exception 'No puedes invitar a ese rocódromo' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('app_invite:' || me, 0));
  delete from public.app_invites i where i.created_by = me and i.used_at is null and i.expires_at < now();
  if (select count(*) from public.app_invites i where i.created_by = me and i.created_at > now() - interval '1 day')
     >= (case when private.is_owner() then 100 else 20 end) then
    raise exception 'Has creado muchos enlaces hoy. Sigue mañana';
  end if;
  insert into public.app_invites (token_hash, created_by, site_id) values (private.invite_hash(token), me, create_app_invite.site);
  return token;
end $$;

-- Quién invita y a dónde. `app_invite_from` se queda para las versiones ya abiertas
create function public.app_invite_info(token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('from', p.display_name, 'site_id', t.id, 'site', t.name)
    from public.app_invites i join public.profiles p on p.id = i.created_by left join public.sites t on t.id = i.site_id
   where i.token_hash = private.invite_hash(coalesce(app_invite_info.token, '')) and private.invite_alive(i)
$$;

create or replace function public.accept_app_invite(token text, name text) returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  inv public.app_invites;
  result public.profiles;
  known boolean;
begin
  if me is null then
    raise exception 'Hace falta iniciar sesión' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where id = me)
     and not exists (select 1 from auth.users where id = me and email_confirmed_at is not null) then
    raise exception 'Confirma tu email antes de unirte' using errcode = '42501';
  end if;
  -- Bloquear la fila: dos personas no pueden usar el mismo enlace a la vez
  select * into inv from public.app_invites i
   where i.token_hash = private.invite_hash(coalesce(accept_app_invite.token, '')) for update;
  select * into result from public.profiles where id = me;
  known := found;
  -- Con cuenta, el enlace de la app no se gasta; repetir el propio no falla
  if known and (inv.id is null or inv.site_id is null or inv.used_by = me) then
    return result;
  end if;
  if inv.id is null or not private.invite_alive(inv) then
    raise exception 'Este enlace ya no vale. Pide otro a quien te lo mandó';
  end if;
  if not known then
    -- Sin la pared del grupo: solo se abre lo que diga el enlace
    perform set_config('muro.free', 'on', true);
    insert into public.profiles (id, display_name) values (me, btrim(accept_app_invite.name)) returning * into result;
    perform set_config('muro.free', '', true);
  end if;
  insert into public.wall_access (user_id, version_id)
    select me, w.id from public.wall_versions w where w.site_id = inv.site_id and w.is_active and w.published_at is not null
    on conflict do nothing;
  -- Quien ya entraba en todas no lo gasta
  if not known or found then
    update public.app_invites set used_by = me, used_at = now() where id = inv.id;
  end if;
  return result;
end $$;

revoke all on function public.invite_sites(), public.create_app_invite(uuid), public.app_invite_info(text) from public, anon;
grant execute on function public.invite_sites(), public.create_app_invite(uuid) to authenticated;
grant execute on function public.app_invite_info(text) to anon, authenticated;
