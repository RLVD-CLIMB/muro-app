-- El admin puede eliminar cuentas. Sus bloques publicados pasan al admin (con las repeticiones
-- de los demás); sus borradores, repeticiones y carpetas se borran con la cuenta.

create function public.delete_user(u uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  target_is_admin boolean;
begin
  if not private.is_admin() then
    raise exception 'Solo el admin puede eliminar usuarios' using errcode = '42501';
  end if;
  select p.is_admin into target_is_admin from public.profiles p where p.id = u;
  if not found then
    raise exception 'Ese usuario no existe';
  end if;
  if target_is_admin then
    raise exception 'No se puede eliminar a un administrador';
  end if;
  perform set_config('muro.admin_delete', 'on', true);
  delete from public.problems p where p.setter_id = u and p.is_draft;
  perform set_config('muro.reassign', 'on', true);
  update public.problems p set setter_id = auth.uid() where p.setter_id = u;
  -- El perfil, las repeticiones y las carpetas caen en cascada
  delete from auth.users a where a.id = u;
  perform set_config('muro.reassign', '', true);
  perform set_config('muro.admin_delete', '', true);
end $$;
revoke all on function public.delete_user(uuid) from public, anon;
grant execute on function public.delete_user(uuid) to authenticated;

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
