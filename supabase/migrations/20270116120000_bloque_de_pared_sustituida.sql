-- Guardar un bloque marcado en una pared que se acaba de sustituir.
create or replace function public.save_problem(
  p_id uuid,
  p_name text,
  p_setter_grade smallint,
  p_description text,
  p_feet_rule text,
  p_holds jsonb,
  p_draft boolean default false,
  p_no_sharing boolean default false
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
    -- La pared es la de las presas marcadas, aunque la hayan sustituido mientras tanto: así el aviso dice qué ha pasado.
    -- Un borrador sin presas va a la activa más reciente del primer sitio
    select w.id into active
      from jsonb_array_elements(holds) e
      join public.holds h on h.id = (e->>'hold_id')::uuid
      join public.panels p on p.id = h.panel_id
      join public.wall_versions w on w.id = p.version_id
      limit 1;
    if active is null then
      select id into active from public.wall_versions where is_active
        order by site_id <> private.home_site(), published_at desc limit 1;
    end if;
    if active is null then
      raise exception 'No hay ninguna pared activa';
    end if;
    insert into public.problems (version_id, setter_id, name, setter_grade, description, feet_rule, is_draft, no_sharing)
    values (active, auth.uid(), clean_name, p_setter_grade, coalesce(p_description, ''), p_feet_rule, p_draft, p_no_sharing)
    returning id into pid;
  else
    update public.problems
    set name = clean_name, setter_grade = p_setter_grade,
        description = coalesce(p_description, ''), feet_rule = p_feet_rule, is_draft = p_draft, no_sharing = p_no_sharing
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
