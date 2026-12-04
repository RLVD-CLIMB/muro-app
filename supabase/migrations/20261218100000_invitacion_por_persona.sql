-- Los fallos con el código de invitación se cuentan por persona (5 por hora). El límite común
-- sube a 100 por hora y queda como red de seguridad: antes bastaban 20 códigos falsos de un
-- desconocido, sin cuenta, para que nadie pudiera unirse.
-- Comprobar el código sin cuenta ya no existe: el código se valida al unirse, con el email confirmado.

drop function public.check_invite_code(text);

create table private.invite_failures (
  user_id uuid primary key,
  failures int not null,
  window_start timestamptz not null
);
revoke all on private.invite_failures from public, anon, authenticated;

create or replace function private.invite_rate_limited() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select failed_attempts >= 100 and attempts_window_start > now() - interval '1 hour'
     from public.group_settings where id = 1),
    false)
$$;

create function private.user_invite_limited(u uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select failures >= 5 and window_start > now() - interval '1 hour' from private.invite_failures where user_id = u),
    false)
$$;

create function private.register_user_failure(u uuid) returns void
language sql volatile security definer set search_path = '' as $$
  insert into private.invite_failures as f (user_id, failures, window_start) values (u, 1, now())
  on conflict (user_id) do update set
    failures = case when f.window_start <= now() - interval '1 hour' then 1 else f.failures + 1 end,
    window_start = case when f.window_start <= now() - interval '1 hour' then now() else f.window_start end
$$;

revoke all on function private.user_invite_limited(uuid), private.register_user_failure(uuid) from public, anon, authenticated;

-- Igual que en 20261215, con el límite por persona
create or replace function public.join_group(code text, name text) returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  current_code text;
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
  if private.user_invite_limited(me) or private.invite_rate_limited() then
    raise exception 'Demasiados intentos, prueba más tarde';
  end if;
  -- Bloquear la fila: dos personas no pueden gastar el mismo código a la vez
  select invite_code into current_code from public.group_settings where id = 1 for update;
  if regexp_replace(coalesce(code, ''), '\D', '', 'g') <> current_code then
    perform private.register_failed_attempt();
    perform private.register_user_failure(me);
    return null;
  end if;
  lock table public.profiles in share row exclusive mode;
  insert into public.profiles (id, display_name, is_admin, is_owner)
  select me, btrim(name), first_one, first_one
  from (select not exists (select 1 from public.profiles where not is_generic) as first_one) f
  returning * into result;
  update public.group_settings set invite_code = private.new_invite_code() where id = 1;
  return result;
end $$;
