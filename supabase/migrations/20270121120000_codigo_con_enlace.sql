-- «Pedir código» vale para todas las altas: un enlace de invitación ya no lo sustituye (decisión del 2026-12-25).
-- Quien ya tiene cuenta no lo vuelve a poner.

-- Gasta el código del grupo. Si no es, devuelve falso en vez de fallar: así el intento queda contado
create function private.spend_invite_code(code text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  current_code text;
begin
  if private.user_invite_limited(me) or private.invite_rate_limited() then
    raise exception 'Demasiados intentos, prueba más tarde';
  end if;
  -- Bloquear la fila: dos personas no pueden gastar el mismo código a la vez
  select g.invite_code into current_code from public.group_settings g where g.id = 1 for update;
  if regexp_replace(coalesce(spend_invite_code.code, ''), '\D', '', 'g') is distinct from current_code then
    perform private.register_failed_attempt();
    perform private.register_user_failure(me);
    return false;
  end if;
  update public.group_settings set invite_code = private.new_invite_code() where id = 1;
  return true;
end $$;

-- Para las altas con enlace: sin «Pedir código» pasa; con él, hace falta escribirlo
create function private.code_ok(code text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not public.code_required() then
    return true;
  end if;
  if coalesce(btrim(code_ok.code), '') = '' then
    raise exception 'Hace falta el código de invitación' using errcode = '42501';
  end if;
  return private.spend_invite_code(code_ok.code);
end $$;
revoke all on function private.spend_invite_code(text), private.code_ok(text) from public;

-- Igual que en 20261218100000, con la comprobación compartida
create or replace function public.join_group(code text, name text) returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  result public.profiles;
begin
  if me is null then
    raise exception 'Hace falta iniciar sesión' using errcode = '42501';
  end if;
  select * into result from public.profiles where id = me;
  if found then
    return result;
  end if;
  if not exists (select 1 from auth.users where id = me and email_confirmed_at is not null) then
    raise exception 'Confirma tu email antes de unirte' using errcode = '42501';
  end if;
  if not private.spend_invite_code(join_group.code) then
    return null;
  end if;
  lock table public.profiles in share row exclusive mode;
  insert into public.profiles (id, display_name, is_admin, is_owner)
  select me, btrim(join_group.name), first_one, first_one
  from (select not exists (select 1 from public.profiles where not is_generic) as first_one) f
  returning * into result;
  return result;
end $$;

-- Igual que en 20270121110000, más el código
drop function public.accept_app_invite(text, text);
create function public.accept_app_invite(token text, name text, code text default null) returns public.profiles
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
    if not private.code_ok(accept_app_invite.code) then
      return null;
    end if;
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

-- Igual que en 20270115120000, más el código
drop function public.accept_site_invite(text, text);
create function public.accept_site_invite(token text, name text default null, code text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  inv public.site_invites;
begin
  if me is null then
    raise exception 'Hace falta iniciar sesión' using errcode = '42501';
  end if;
  if not exists (select 1 from auth.users where id = me and email_confirmed_at is not null) then
    raise exception 'Confirma tu email antes de aceptar' using errcode = '42501';
  end if;
  -- Bloquear la fila: dos personas no pueden usar el mismo enlace a la vez
  select * into inv from public.site_invites where token_hash = private.invite_hash(coalesce(accept_site_invite.token, '')) for update;
  if inv.id is null or (inv.used_at is not null and inv.used_by is distinct from me) or (inv.used_at is null and inv.expires_at < now())
    or not exists (select 1 from public.sites where id = inv.site_id and status = 'aprobado') then
    raise exception 'Este enlace ya no vale. Pide otro a quien te lo mandó';
  end if;
  if inv.used_at is null then
    if not exists (select 1 from public.profiles where id = me) then
      if not private.code_ok(accept_site_invite.code) then
        return null;
      end if;
      -- Con la Básica, pero sin abrirle ninguna pared: el código solo deja crear la cuenta
      perform set_config('muro.free', 'on', true);
      insert into public.profiles (id, display_name) values (me, btrim(accept_site_invite.name));
      perform set_config('muro.free', '', true);
      insert into public.subscriptions (user_id, plans) values (me, array['basica']) on conflict (user_id) do nothing;
    end if;
    insert into public.site_admins (site_id, user_id) values (inv.site_id, me) on conflict do nothing;
    if inv.with_plan then
      insert into public.subscriptions (user_id, plans) values (me, array['sitio'])
        on conflict (user_id) do update set updated_at = now(),
          plans = array(select distinct unnest(public.subscriptions.plans || array['sitio']));
    end if;
    update public.site_invites set used_by = me, used_at = now() where id = inv.id;
  end if;
  return jsonb_build_object('site', inv.site_id, 'active', private.manages_site(inv.site_id));
end $$;

revoke all on function public.accept_app_invite(text, text, text), public.accept_site_invite(text, text, text) from public, anon;
grant execute on function public.accept_app_invite(text, text, text), public.accept_site_invite(text, text, text) to authenticated;
