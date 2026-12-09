-- Prescripción más expresiva (rangos y carácter de esfuerzo), secciones de sesión, nivel del escalador,
-- objetivos de bloque nuevos y notas de evidencia en la biblioteca

alter table public.session_exercises
  add column sets_max integer check (sets_max between 1 and 50),
  add column reps_max integer check (reps_max between 1 and 500),
  -- Carácter de esfuerzo: «hechas (posibles)»; las hechas son work_s si hay tiempo y si no reps
  add column ce_max integer check (ce_max between 1 and 3600),
  add column section text not null default 'principal'
    check (section in ('calentamiento', 'pared', 'principal', 'compensatorio', 'vuelta')),
  add constraint session_exercises_sets_range check (sets_max is null or (sets is not null and sets_max >= sets)),
  add constraint session_exercises_reps_range check (reps_max is null or (reps is not null and reps_max >= reps)),
  add constraint session_exercises_ce check (ce_max is null or (coalesce(work_s, reps) is not null and ce_max >= coalesce(work_s, reps)));

alter table public.plan_blocks drop constraint plan_blocks_goal_check;
alter table public.plan_blocks add constraint plan_blocks_goal_check check (goal in (
  'base', 'fuerza', 'potencia', 'resistencia', 'resistencia_potencia', 'descarga', 'mantenimiento',
  'acumulacion', 'transformacion', 'realizacion', 'tapering', 'recuperacion', 'otro'));

alter table public.exercises
  add column evidence text not null default '' check (char_length(evidence) <= 400 and private.clean_text(evidence)),
  add column min_level text check (min_level in ('intermedio', 'avanzado'));

alter table public.profiles
  add column climb_level text check (climb_level in ('principiante', 'intermedio', 'avanzado'));
grant update (climb_level) on public.profiles to authenticated;

-- copy_plan copia también las columnas nuevas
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
    insert into public.plan_blocks (plan_id, position, name, goal, weeks, custom_weeks)
    values (new_plan, b.position, b.name, b.goal, b.weeks, b.custom_weeks) returning id into new_block;
    for s in select * from public.plan_sessions where block_id = b.id loop
      insert into public.plan_sessions (block_id, week, weekday, position, kind, title, notes)
      values (new_block, s.week, s.weekday, s.position, s.kind, s.title, s.notes) returning id into new_session;
      insert into public.session_exercises (session_id, position, exercise_id, sets, sets_max, reps, reps_max, ce_max, section,
        load_kg, load_pct, test_exercise_id, work_s, rest_s, set_rest_s, rpe_target, grade_min, grade_max, problem_ids, notes)
      select new_session, position, exercise_id, sets, sets_max, reps, reps_max, ce_max, section,
        load_kg, load_pct, test_exercise_id, work_s, rest_s, set_rest_s, rpe_target, grade_min, grade_max, problem_ids, notes
      from public.session_exercises where session_id = s.id;
    end loop;
  end loop;
  return new_plan;
end $$;

-- Evidencia y nivel de los ejercicios base que ya existían
update public.exercises set min_level = 'intermedio',
  evidence = 'Método de fuerza del libro de Consuegra. Un ensayo aleatorizado de 2021 con 30 escaladores mejoró el agarre añadiendo lastre cada semana.'
  where owner_id is null and name = 'Suspensión máxima 10"';
update public.exercises set
  evidence = 'Un ensayo de 2022 vio que trabajar al 60–80 % de la fuerza máxima de dedos mejora la resistencia; el libro propone series cortas con pausas de pocos segundos.'
  where owner_id is null and name = 'Repeticiones 7"/3"';
update public.exercises set min_level = 'avanzado',
  evidence = 'El libro lo reserva a escaladores muy fuertes: añade mucha carga al hombro y al codo.'
  where owner_id is null and name = 'Suspensión a una mano';
update public.exercises set min_level = 'avanzado',
  evidence = 'Entrenar potencia exige buena fuerza de agarre y de tracción y no hacerlo con fatiga. En un registro de 488 lesiones de dedo, el campus se asoció a más roturas de lumbricales.'
  where owner_id is null and name = 'Campus board';

-- Métodos nuevos de la biblioteca base, con una nota de evidencia propia
insert into public.exercises (owner_id, name, category, measure, is_test, description, evidence, min_level) values
  (null, 'Suspensión en canto grande con lastre', 'dedos', 'kg', false,
   'Colgado con brazos estirados y escápulas atrás, agarre en extensión o semiarqueo, en un canto de 14–20 mm. Series de 5–15 s con 3–5 min de descanso.',
   'Es el método de fuerza que respalda el ensayo de 2021: subir el lastre mejora más que solo escalar. El libro lo recomienda antes que el canto mínimo.', 'intermedio'),
  (null, 'Suspensión en canto mínimo sin lastre', 'dedos', 'segundos', false,
   'Colgarse del canto más pequeño que aguantes de 5 a 15 s, sin lastre, con 3–5 min de descanso.',
   'Lo propone el libro. En el ensayo de 2021, reducir el canto cada semana no mejoró más que escalar solo.', 'intermedio'),
  (null, 'Suspensiones intermitentes', 'dedos', 'segundos', false,
   '10 s colgado y 5 s de pausa, 4–5 veces por serie, 3–5 series con 1 min entre series. Canto con el que llegues a completar todo.',
   'Mejora la resistencia de dedos según un ensayo de 2022 (60–80 % de la fuerza máxima) y el libro.', null),
  (null, 'Suspensión en barra o canto grande (iniciación)', 'dedos', 'segundos', false,
   'Colgado de la barra o de un canto de 24 mm o más, con agarre trifalángico, hasta 1–2 minutos acumulados.',
   'Alternativa del libro para quien aún no tiene el nivel para lastre o cantos pequeños. Sin ensayo propio contrastado.', null),
  (null, 'Dominadas excéntricas', 'tiron', 'reps', false,
   'Solo la bajada controlada de 3 a 9 s, desde arriba. Para quien aún no hace una dominada; después se añade lastre a la bajada.',
   'Método del libro. No he contrastado esta cifra con ensayos.', null),
  (null, 'Escalada continua de baja intensidad', 'escalada', 'segundos', false,
   'Escalar sin bajar del panel a esfuerzo suave (unos 2 sobre 5) entre 5 y 45 minutos, sin llegar a hincharte.',
   'Lo propone el libro para el flujo sanguíneo del antebrazo; un estudio de 18 semanas en principiantes lo respalda.', null),
  (null, 'Intervalos intensos con recuperación activa', 'escalada', 'segundos', false,
   'Bloques de 4 a 12 movimientos muy duros, intercalados con travesía fácil libre hasta que baje la hinchazón.',
   'Método del libro. Un estudio de 2016 observó mejor rendimiento con recuperación activa de los flexores.', null),
  (null, 'Travesías de calentamiento progresivo', 'calentamiento', 'libre', false,
   'Travesías cada vez más intensas que imiten el gesto del día; activar sin fatigar.',
   'Propuesta del libro; no hay ensayo concreto contrastado.', null),
  (null, 'Feet forward (core en pared)', 'core', 'reps', false,
   'En desplome, tocar con el pie la siguiente presa de mano antes de cogerla. Series de 4–5 movimientos.',
   'Ejercicio de activación que propone el libro.', null),
  (null, 'Test de suspensión en regleta de 14 mm', 'dedos', 'segundos', true,
   'Tiempo máximo colgado en una regleta de 14 mm. Una pauta del libro: menos de 30 s es nivel bajo, 30–50 medio, más de 50 alto.',
   'Pauta de nivel que cita el libro; úsala como orientación.', null);
