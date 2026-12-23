-- Cada uno puede borrar su cuenta. El borrado es el mismo que hace el admin en Usuarios.
create or replace function public.guard_climbing() returns trigger
language plpgsql set search_path = '' as $$
declare
  v uuid;
  draft boolean;
  hold_version uuid;
  r record := case when tg_op = 'DELETE' then old else new end;
begin
  -- Al eliminar una cuenta (erase_user apunta cuál): cambia el autor y se recuentan las repeticiones, nada más
  if tg_op = 'UPDATE' and tg_table_name = 'problems' and coalesce(current_setting('muro.reassign', true), '') <> '' then
    if (private.is_admin() or current_setting('muro.reassign', true) = auth.uid()::text) and to_jsonb(new) - '{setter_id,repeats,avg_stars,consensus_grade}'::text[]
                        = to_jsonb(old) - '{setter_id,repeats,avg_stars,consensus_grade}'::text[] then
      return new;
    end if;
  end if;

  -- Desligar una variante (al borrar su bloque padre) no toca nada más: vale aunque la pared sea antigua
  if tg_op = 'UPDATE' and tg_table_name = 'problems' then
    if old.parent_id is not null and new.parent_id is null and to_jsonb(new) - 'parent_id' = to_jsonb(old) - 'parent_id' then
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
    -- Quien borra su cuenta se lleva sus ascensiones, también las de paredes archivadas
    if tg_table_name = 'ascents' then
      if old.user_id = auth.uid() and current_setting('muro.reassign', true) = auth.uid()::text then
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

create function private.erase_user(u uuid, heir uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('muro.admin_delete', 'on', true);
  delete from public.problems p where p.setter_id = u and p.is_draft;
  perform set_config('muro.reassign', u::text, true);
  update public.problems p set setter_id = heir where p.setter_id = u;
  -- La cuenta (si la tiene) y el perfil; las repeticiones y las carpetas caen en cascada
  delete from auth.users a where a.id = u;
  delete from public.profiles p where p.id = u;
  perform set_config('muro.reassign', '', true);
  perform set_config('muro.admin_delete', '', true);
end $$;
revoke all on function private.erase_user(uuid, uuid) from public, anon, authenticated;

create or replace function public.delete_user(u uuid, heir uuid default null) returns void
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
  perform private.erase_user(u, heir);
end $$;

-- Los bloques publicados se quedan en el muro, a nombre de «Escalador anónimo».
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  target public.profiles;
  heir uuid;
begin
  select * into target from public.profiles p where p.id = me;
  if not found then
    raise exception 'Hace falta iniciar sesión' using errcode = '42501';
  end if;
  if target.is_admin then
    raise exception 'Un administrador no puede borrar su cuenta';
  end if;
  if exists (select 1 from public.problems p where p.setter_id = me and not p.is_draft) then
    select p.id into heir from public.profiles p
      where p.is_generic and p.display_name = 'Escalador anónimo' order by p.created_at limit 1;
    if heir is null then
      insert into public.profiles (id, display_name, is_generic) values (gen_random_uuid(), 'Escalador anónimo', true) returning id into heir;
    end if;
  end if;
  perform private.erase_user(me, heir);
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
