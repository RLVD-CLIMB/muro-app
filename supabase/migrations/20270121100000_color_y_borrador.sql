-- Color elegido de una fase (tono 0-359; vacío = el de su objetivo) y plantillas en borrador.
-- Solo añade: la app publicada sigue igual, así que se puede aplicar antes de publicar la nueva.
-- Los permisos de estas tablas son por tabla: las columnas nuevas ya entran.
alter table public.plan_blocks add column color smallint check (color between 0 and 359);
alter table public.plans add column is_draft boolean not null default false;

-- Copiar un plan se lleva también el color; la copia nunca es borrador
create or replace function public.copy_plan(p uuid, to_client uuid, to_group uuid, start date) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  src public.plans;
  new_plan uuid;
  b record;
  new_block uuid;
  s record;
  new_session uuid;
begin
  select * into src from public.plans where id = p and owner_id = auth.uid();
  if not found then
    raise exception 'Ese plan no es tuyo' using errcode = '42501';
  end if;
  insert into public.plans (name, start_date, client_id, group_id, parent_plan_id, notes)
  values (src.name, coalesce(start, src.start_date), to_client, to_group, p, src.notes)
  returning id into new_plan;
  for b in select * from public.plan_blocks where plan_id = p loop
    insert into public.plan_blocks (plan_id, position, name, goal, weeks, custom_weeks, color)
    values (new_plan, b.position, b.name, b.goal, b.weeks, b.custom_weeks, b.color) returning id into new_block;
    for s in select * from public.plan_sessions where block_id = b.id loop
      insert into public.plan_sessions (block_id, week, weekday, position, kind, title, notes)
      values (new_block, s.week, s.weekday, s.position, s.kind, s.title, s.notes) returning id into new_session;
      insert into public.session_exercises (session_id, position, exercise_id, sets, sets_max, reps, reps_max, ce_max, section,
        load_kg, load_pct, load_step, test_exercise_id, work_s, rest_s, set_rest_s, rpe_target, grade_min, grade_max, problem_ids, notes)
      select new_session, position, exercise_id, sets, sets_max, reps, reps_max, ce_max, section,
        load_kg, load_pct, load_step, test_exercise_id, work_s, rest_s, set_rest_s, rpe_target, grade_min, grade_max, problem_ids, notes
      from public.session_exercises where session_id = s.id;
    end loop;
  end loop;
  return new_plan;
end $$;
