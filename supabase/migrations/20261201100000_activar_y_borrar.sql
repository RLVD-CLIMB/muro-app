-- Activar o desactivar paredes publicadas y borrar muros y bloques (solo admin).
-- Puede no haber ninguna pared activa.

-- ─────────────────────────────────────────── Protecciones
-- Las funciones de borrado ponen la marca muro.admin_delete (local a la transacción).
-- La marca sola no vale: además quien llama tiene que ser admin, y solo afecta a DELETE.

create or replace function public.guard_wall_versions() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if coalesce(current_setting('muro.admin_delete', true), '') = 'on' then
      if private.is_admin() then
        return old;
      end if;
    end if;
    if old.published_at is not null then
      raise exception 'Una versión publicada no se puede borrar';
    end if;
    return old;
  end if;
  if coalesce(current_setting('muro.publishing', true), '') <> 'on' then
    if tg_op = 'INSERT' and (new.is_active or new.published_at is not null) then
      raise exception 'Una versión nueva empieza como borrador; publícala con publish_version()';
    end if;
    if tg_op = 'UPDATE' and (new.is_active is distinct from old.is_active
                             or new.published_at is distinct from old.published_at) then
      raise exception 'Activar una versión solo se hace publicándola';
    end if;
  end if;
  return new;
end $$;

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
    select p.version_id, p.is_draft into v, draft from public.problems p where p.id = r.problem_id;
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

-- A mano, cada autor solo borra sus borradores; el admin borra con delete_problem()
drop policy "autor o admin borran" on public.problems;
create policy "autor borra sus borradores" on public.problems
  for delete to authenticated using (setter_id = (select auth.uid()) and is_draft);

-- ─────────────────────────────────────────── Activar

create function public.set_version_active(v uuid, active boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Solo el admin puede activar o desactivar una pared' using errcode = '42501';
  end if;
  if coalesce(private.version_state(v), 'draft') = 'draft' then
    raise exception 'Solo se puede activar o desactivar una pared publicada';
  end if;
  perform set_config('muro.publishing', 'on', true);
  -- Primero se apagan las demás: el índice único no admite dos activas
  if active then
    update public.wall_versions set is_active = false where is_active and id <> v;
  end if;
  update public.wall_versions set is_active = active where id = v;
  perform set_config('muro.publishing', '', true);
end $$;

-- ─────────────────────────────────────────── Borrar

-- Se cuenta aquí porque las reglas de lectura ocultan al admin los borradores ajenos
create function public.wall_deletion_summary(v uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Solo el admin puede borrar una pared' using errcode = '42501';
  end if;
  if not exists (select 1 from public.wall_versions w where w.id = v) then
    raise exception 'La pared no existe';
  end if;
  return json_build_object(
    'problems', (select count(*) from public.problems p where p.version_id = v),
    'drafts', (select count(*) from public.problems p where p.version_id = v and p.is_draft),
    'ascents', (select count(*) from public.ascents a
                join public.problems p on p.id = a.problem_id where p.version_id = v));
end $$;

-- Devuelve las rutas de las fotos para que la app las borre de Storage
create function public.delete_wall(v uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare
  paths text[];
begin
  if not private.is_admin() then
    raise exception 'Solo el admin puede borrar una pared' using errcode = '42501';
  end if;
  -- Bloquear la pared: que no entre un bloque ni un panel mientras se borra
  perform 1 from public.wall_versions w where w.id = v for update;
  if not found then
    raise exception 'La pared no existe';
  end if;
  select coalesce(array_agg(p.image_path order by p.position), '{}') into paths
  from public.panels p where p.version_id = v;

  perform set_config('muro.admin_delete', 'on', true);
  -- Primero los bloques: las presas usadas tienen el borrado restringido
  delete from public.problems p where p.version_id = v;
  delete from public.wall_versions w where w.id = v;
  perform set_config('muro.admin_delete', '', true);
  return paths;
end $$;

create function public.delete_problem(p uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Solo el admin puede borrar un bloque' using errcode = '42501';
  end if;
  perform set_config('muro.admin_delete', 'on', true);
  delete from public.problems pr where pr.id = p;
  if not found then
    raise exception 'El bloque no existe';
  end if;
  perform set_config('muro.admin_delete', '', true);
end $$;

revoke all on function public.set_version_active(uuid, boolean), public.wall_deletion_summary(uuid),
  public.delete_wall(uuid), public.delete_problem(uuid)
  from public, anon;
grant execute on function public.set_version_active(uuid, boolean), public.wall_deletion_summary(uuid),
  public.delete_wall(uuid), public.delete_problem(uuid)
  to authenticated;

-- ─────────────────────────────────────────── Fotos
-- Storage solo borra lo que se puede leer: sin esta política, remove() no borra nada y no da error
create policy "admin lee fotos del muro" on storage.objects
  for select to authenticated using (bucket_id = 'wall-photos' and (select private.is_admin()));

-- ─────────────────────────────────────────── Guardar
-- Igual que antes; solo cambia el aviso cuando no hay pared activa

create or replace function public.save_problem(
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
      raise exception 'No hay ninguna pared activa';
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
