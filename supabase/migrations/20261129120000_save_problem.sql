-- Guardar un bloque y sus presas de una vez (todo o nada).
-- security invoker: se aplican las reglas de quien lo llama (RLS y triggers).

create function public.save_problem(
  p_id uuid,
  p_name text,
  p_setter_grade smallint,
  p_description text,
  p_feet_rule text,
  p_holds jsonb
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  pid uuid := p_id;
  active uuid;
begin
  if btrim(coalesce(p_name, '')) = '' then
    raise exception 'Ponle nombre';
  end if;
  if not exists (select 1 from jsonb_array_elements(coalesce(p_holds, '[]')) e where e->>'role' = 'start') then
    raise exception 'Marca al menos una presa de salida';
  end if;
  if not exists (select 1 from jsonb_array_elements(coalesce(p_holds, '[]')) e where e->>'role' = 'top') then
    raise exception 'Marca al menos una presa de top';
  end if;

  if pid is null then
    select id into active from public.wall_versions where is_active;
    if active is null then
      raise exception 'Aún no hay ninguna pared publicada';
    end if;
    insert into public.problems (version_id, setter_id, name, setter_grade, description, feet_rule)
    values (active, auth.uid(), btrim(p_name), p_setter_grade, coalesce(p_description, ''), p_feet_rule)
    returning id into pid;
  else
    update public.problems
    set name = btrim(p_name), setter_grade = p_setter_grade,
        description = coalesce(p_description, ''), feet_rule = p_feet_rule
    where id = pid;
    -- Las reglas solo dejan actualizar al autor o al admin: si no ha cambiado nada, no es suyo
    if not found then
      raise exception 'Solo el autor o el admin pueden editar este bloque';
    end if;
    delete from public.problem_holds where problem_id = pid;
  end if;

  insert into public.problem_holds (problem_id, hold_id, role)
  select pid, (e->>'hold_id')::uuid, e->>'role'
  from jsonb_array_elements(p_holds) e;

  return pid;
end $$;

revoke all on function public.save_problem(uuid, text, smallint, text, text, jsonb) from public, anon;
grant execute on function public.save_problem(uuid, text, smallint, text, text, jsonb) to authenticated;
