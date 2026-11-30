-- Guardar las ascensiones y las presas de bloque aunque quien escribe no pueda leer el bloque.
-- guard_climbing se ejecuta con los permisos de quien escribe: un borrador ajeno no se ve, así
-- que se tomaba por un borrado en cascada y se podía apuntar una ascensión en él.

-- Estado de un bloque sin pasar por RLS. Sin filas solo si de verdad no existe.
create function private.problem_state(pid uuid) returns table (version_id uuid, is_draft boolean)
language sql stable security definer set search_path = '' as $$
  select p.version_id, p.is_draft from public.problems p where p.id = pid
$$;
revoke all on function private.problem_state(uuid) from public, anon;
grant execute on function private.problem_state(uuid) to authenticated;

-- Igual que antes; solo cambia cómo se averigua de qué bloque se trata
create or replace function public.guard_climbing() returns trigger
language plpgsql set search_path = '' as $$
declare
  v uuid;
  draft boolean;
  hold_version uuid;
  r record := case when tg_op = 'DELETE' then old else new end;
begin
  if tg_op = 'DELETE' and coalesce(current_setting('muro.admin_delete', true), '') = 'on' then
    if private.is_admin() then
      return old;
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
