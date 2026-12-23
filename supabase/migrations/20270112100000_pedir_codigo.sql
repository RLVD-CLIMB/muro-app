-- Interruptor del administrador principal: pedir o no un código para registrarse. Encendido mientras la app se termina.
-- Lo comprueba la base, así que vale igual para el email y para Google.
alter table public.group_settings add column require_code boolean not null default true;

-- La pantalla de registro lo pregunta antes de tener cuenta; solo dice sí o no
create function public.code_required() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select require_code from public.group_settings where id = 1), true)
$$;
revoke all on function public.code_required() from public;
grant execute on function public.code_required() to anon, authenticated;

create function public.set_code_required(value boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_owner) then
    raise exception 'Solo el administrador principal decide si hace falta código' using errcode = '42501';
  end if;
  update public.group_settings set require_code = coalesce(value, true) where id = 1;
end $$;
revoke all on function public.set_code_required(boolean) from public, anon;
grant execute on function public.set_code_required(boolean) to authenticated;

-- Igual que antes, más la comprobación del interruptor
create or replace function public.open_account(name text) returns public.profiles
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
  -- El primer usuario de una instalación entra con el código: será el administrador
  if public.code_required() or not exists (select 1 from public.profiles where not is_generic) then
    raise exception 'Hace falta el código de invitación' using errcode = '42501';
  end if;
  perform set_config('muro.free', 'on', true);
  insert into public.profiles (id, display_name) values (me, btrim(open_account.name)) returning * into result;
  perform set_config('muro.free', '', true);
  return result;
end $$;
