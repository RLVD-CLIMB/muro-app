-- Usuarios: el admin elimina cuentas y crea autores genéricos (solo un nombre, nadie entra con
-- ellos); los bloques publicados de quien se elimina pasan a un genérico. El administrador
-- principal es el único que da y quita el permiso de administrador.

-- Un genérico no tiene cuenta: el perfil deja de depender de auth.users, y al borrar una cuenta
-- su perfil se borra con este disparador (antes lo hacía la clave ajena)
alter table public.profiles drop constraint profiles_id_fkey;

create function private.drop_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.profiles p where p.id = old.id;
  return old;
end $$;
revoke all on function private.drop_profile() from public, anon, authenticated;
create trigger on_auth_user_deleted after delete on auth.users
for each row execute function private.drop_profile();

alter table public.profiles
  add column is_generic boolean not null default false,
  add column is_owner boolean not null default false,
  add constraint profiles_generic_sin_permisos check (not (is_generic and (is_admin or is_owner))),
  add constraint profiles_principal_es_admin check (not is_owner or is_admin);
create unique index profiles_un_principal on public.profiles (is_owner) where is_owner;
-- El administrador más antiguo es el principal
update public.profiles set is_owner = true
where id = (select p.id from public.profiles p where p.is_admin order by p.created_at, p.id limit 1);

-- Igual que en 20261129100000; el primero en unirse es además el principal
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

create function public.create_generic_user(name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  new_id uuid := gen_random_uuid();
begin
  if not private.is_admin() then
    raise exception 'Solo el admin puede crear usuarios genéricos' using errcode = '42501';
  end if;
  insert into public.profiles (id, display_name, is_generic) values (new_id, btrim(name), true);
  return new_id;
end $$;

create function public.set_admin(u uuid, value boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  target public.profiles;
begin
  if not exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_owner) then
    raise exception 'Solo el administrador principal cambia los permisos' using errcode = '42501';
  end if;
  select * into target from public.profiles p where p.id = u;
  if not found then
    raise exception 'Ese usuario no existe';
  end if;
  if target.is_owner then
    raise exception 'El administrador principal no se puede cambiar';
  end if;
  if target.is_generic then
    raise exception 'Un usuario genérico no puede ser administrador';
  end if;
  update public.profiles set is_admin = value where id = u;
end $$;

create function public.delete_user(u uuid, heir uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  target public.profiles;
begin
  if not private.is_admin() then
    raise exception 'Solo el admin puede eliminar usuarios' using errcode = '42501';
  end if;
  select * into target from public.profiles p where p.id = u;
  if not found then
    raise exception 'Ese usuario no existe';
  end if;
  if target.is_admin then
    raise exception 'No se puede eliminar a un administrador';
  end if;
  if heir is not null and not exists (select 1 from public.profiles p where p.id = heir and p.is_generic and p.id <> u) then
    raise exception 'Los bloques solo pueden pasar a un usuario genérico';
  end if;
  if heir is null and exists (select 1 from public.problems p where p.setter_id = u and not p.is_draft) then
    raise exception 'Elige el usuario genérico que se queda sus bloques';
  end if;
  perform set_config('muro.admin_delete', 'on', true);
  delete from public.problems p where p.setter_id = u and p.is_draft;
  perform set_config('muro.reassign', 'on', true);
  update public.problems p set setter_id = heir where p.setter_id = u;
  -- La cuenta (si la tiene) y el perfil; las repeticiones y las carpetas caen en cascada
  delete from auth.users a where a.id = u;
  delete from public.profiles p where p.id = u;
  perform set_config('muro.reassign', '', true);
  perform set_config('muro.admin_delete', '', true);
end $$;

revoke all on function public.create_generic_user(text), public.set_admin(uuid, boolean), public.delete_user(uuid, uuid) from public, anon;
grant execute on function public.create_generic_user(text), public.set_admin(uuid, boolean), public.delete_user(uuid, uuid) to authenticated;

-- Igual que en 20261205100000; solo se añade el cambio de autor
create or replace function public.guard_climbing() returns trigger
language plpgsql set search_path = '' as $$
declare
  v uuid;
  draft boolean;
  hold_version uuid;
  r record := case when tg_op = 'DELETE' then old else new end;
begin
  -- Al eliminar una cuenta (delete_user): cambia el autor y se recuentan las repeticiones, nada más
  if tg_op = 'UPDATE' and tg_table_name = 'problems' and coalesce(current_setting('muro.reassign', true), '') = 'on' then
    if private.is_admin() and to_jsonb(new) - '{setter_id,repeats,avg_stars,consensus_grade}'::text[]
                          = to_jsonb(old) - '{setter_id,repeats,avg_stars,consensus_grade}'::text[] then
      return new;
    end if;
  end if;

  if tg_op = 'DELETE' and coalesce(current_setting('muro.admin_delete', true), '') = 'on' then
    if private.is_admin() then
      return old;
    end if;
    -- El autor, solo sobre su bloque; en un if aparte porque las otras tablas no tienen setter_id
    if tg_table_name = 'problems' then
      if old.setter_id = auth.uid() then
        return old;
      end if;
    end if;
  end if;

  if tg_table_name = 'problems' then
    v := r.version_id;
    if tg_op = 'UPDATE' then
      if new.version_id is distinct from old.version_id or new.setter_id is distinct from old.setter_id then
        raise exception 'No se puede cambiar la versión ni el autor de un bloque';
      end if;
      if (new.name, new.setter_grade, new.description, new.feet_rule, new.is_draft)
         is distinct from (old.name, old.setter_grade, old.description, old.feet_rule, old.is_draft) then
        new.updated_at := now();
      end if;
    end if;
    -- Con ascensiones no vuelve a borrador ni se borra: se perdería lo apuntado por otros
    if (tg_op = 'UPDATE' and new.is_draft and not old.is_draft) or tg_op = 'DELETE' then
      if exists (select 1 from public.ascents a where a.problem_id = r.id) then
        raise exception 'Este bloque ya tiene ascensiones';
      end if;
    end if;
  else
    select s.version_id, s.is_draft into v, draft from private.problem_state(r.problem_id) s;
  end if;

  -- Al borrar en cascada, el bloque ya no existe: nada que vigilar
  if v is null then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if private.version_state(v) is distinct from 'active' then
    raise exception 'La versión está archivada y es de solo lectura';
  end if;

  if tg_table_name = 'ascents' and tg_op <> 'DELETE' and draft then
    raise exception 'Este bloque es un borrador';
  end if;

  if tg_table_name = 'problem_holds' and tg_op <> 'DELETE' then
    select pa.version_id into hold_version
    from public.holds h join public.panels pa on pa.id = h.panel_id
    where h.id = new.hold_id;
    if hold_version is distinct from v then
      raise exception 'La presa no pertenece a la versión del bloque';
    end if;
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end $$;
