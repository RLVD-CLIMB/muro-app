-- Variantes: un bloque puede colgar de otro de la misma pared («padre»). Cada variante es un bloque normal
-- (sus presas, ascensiones y puntos); solo se agrupan en la lista. Un padre no cuelga de otro.
-- Si se borra el padre, las variantes se quedan como bloques sueltos.

alter table public.problems add column parent_id uuid references public.problems (id) on delete set null;
create index problems_parent_idx on public.problems (parent_id) where parent_id is not null;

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

-- Cambiar de padre solo por aquí: el autor del bloque o el admin; null lo desliga.
create function public.set_problem_parent(p uuid, new_parent uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me record;
  par record;
begin
  select pr.setter_id, pr.version_id into me from public.problems pr where pr.id = p;
  if not found then
    raise exception 'El bloque no existe';
  end if;
  if not (private.is_admin() or (private.is_member() and me.setter_id is not distinct from auth.uid())) then
    raise exception 'Solo el autor o el admin pueden cambiar las variantes de un bloque' using errcode = '42501';
  end if;
  if new_parent is not null then
    select pr.version_id, pr.parent_id into par from public.problems pr where pr.id = new_parent;
    if not found or new_parent = p then
      raise exception 'El bloque principal no es válido';
    end if;
    if par.version_id is distinct from me.version_id then
      raise exception 'La variante y su bloque principal deben ser de la misma pared';
    end if;
    if par.parent_id is not null or exists (select 1 from public.problems c where c.parent_id = p) then
      raise exception 'Una variante no puede tener variantes';
    end if;
  end if;
  update public.problems set parent_id = new_parent where id = p;
end $$;
revoke all on function public.set_problem_parent(uuid, uuid) from public, anon;
grant execute on function public.set_problem_parent(uuid, uuid) to authenticated;
