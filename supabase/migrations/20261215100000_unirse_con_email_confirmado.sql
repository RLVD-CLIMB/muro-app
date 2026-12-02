-- Unirse al grupo exige email confirmado. El resto de join_group es igual que en 20261207.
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
  -- Sin email confirmado no se une nadie (Supabase ya no da sesión antes, esto es por si cambia la configuración)
  if not exists (select 1 from auth.users where id = me and email_confirmed_at is not null) then
    raise exception 'Confirma tu email antes de unirte' using errcode = '42501';
  end if;
  if private.invite_rate_limited() then
    raise exception 'Demasiados intentos, prueba más tarde';
  end if;
  -- Bloquear la fila: dos personas no pueden gastar el mismo código a la vez
  select invite_code into current_code from public.group_settings where id = 1 for update;
  if regexp_replace(coalesce(code, ''), '\D', '', 'g') <> current_code then
    perform private.register_failed_attempt();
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
