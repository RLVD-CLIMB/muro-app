-- Borradores de bloque: solo los ve su autor, pueden estar a medias y no se pueden repetir.

alter table public.problems add column is_draft boolean not null default false;

-- El autor puede marcar o desmarcar su bloque como borrador (además de lo que ya podía escribir)
grant insert (is_draft) on public.problems to authenticated;
grant update (is_draft) on public.problems to authenticated;

-- ─────────────────────────────────────────── Lectura

drop policy "todos leen bloques" on public.problems;
create policy "todos leen bloques publicados y el autor sus borradores" on public.problems
  for select to anon, authenticated
  using (not is_draft or setter_id = (select auth.uid()));

drop policy "todos leen presas de bloques" on public.problem_holds;
create policy "presas de bloques visibles" on public.problem_holds
  for select to anon, authenticated
  using (exists (select 1 from public.problems p where p.id = problem_id));  -- aplica la regla de problems

drop policy "leer perfiles" on public.profiles;
create policy "leer perfiles" on public.profiles
  for select to anon, authenticated
  using (
    (select private.is_member())
    or exists (select 1 from public.problems p where p.setter_id = profiles.id and not p.is_draft)
  );

-- ─────────────────────────────────────────── Reglas

-- Igual que antes, y además: no se apuntan ascensiones a un borrador
create or replace function public.guard_climbing() returns trigger
language plpgsql set search_path = '' as $$
declare
  v uuid;
  draft boolean;
  hold_version uuid;
  r record := case when tg_op = 'DELETE' then old else new end;
begin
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
  else
    select p.version_id, p.is_draft into v, draft from public.problems p where p.id = r.problem_id;
  end if;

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

-- ─────────────────────────────────────────── Guardar

drop function public.save_problem(uuid, text, smallint, text, text, jsonb);

-- Con p_draft = true no se valida nada (un borrador puede estar a medias);
-- publicar un borrador = llamarla con p_draft = false sobre su id.
create function public.save_problem(
  p_id uuid,
  p_name text,
  p_setter_grade smallint,
  p_description text,
  p_feet_rule text,
  p_holds jsonb,
  p_draft boolean default false
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  pid uuid := p_id;
  active uuid;
  clean_name text := btrim(coalesce(p_name, ''));
  holds jsonb := coalesce(p_holds, '[]'::jsonb);
begin
  if not p_draft then
    if clean_name = '' then
      raise exception 'Ponle nombre';
    end if;
    if not exists (select 1 from jsonb_array_elements(holds) e where e->>'role' = 'start') then
      raise exception 'Marca al menos una presa de salida';
    end if;
    if not exists (select 1 from jsonb_array_elements(holds) e where e->>'role' = 'top') then
      raise exception 'Marca al menos una presa de top';
    end if;
  elsif clean_name = '' then
    clean_name := 'Borrador';
  end if;

  if pid is null then
    select id into active from public.wall_versions where is_active;
    if active is null then
      raise exception 'Aún no hay ninguna pared publicada';
    end if;
    insert into public.problems (version_id, setter_id, name, setter_grade, description, feet_rule, is_draft)
    values (active, auth.uid(), clean_name, p_setter_grade, coalesce(p_description, ''), p_feet_rule, p_draft)
    returning id into pid;
  else
    update public.problems
    set name = clean_name, setter_grade = p_setter_grade,
        description = coalesce(p_description, ''), feet_rule = p_feet_rule, is_draft = p_draft
    where id = pid;
    if not found then
      raise exception 'Solo el autor o el admin pueden editar este bloque';
    end if;
    delete from public.problem_holds where problem_id = pid;
  end if;

  insert into public.problem_holds (problem_id, hold_id, role)
  select pid, (e->>'hold_id')::uuid, e->>'role'
  from jsonb_array_elements(holds) e;

  return pid;
end $$;

revoke all on function public.save_problem(uuid, text, smallint, text, text, jsonb, boolean) from public, anon;
grant execute on function public.save_problem(uuid, text, smallint, text, text, jsonb, boolean) to authenticated;
