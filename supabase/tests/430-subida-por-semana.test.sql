-- La subida de peso de cada semana: se copia con el plan y solo la cambia quien lo prepara.
-- Mismo reparto que en 200 (cada archivo corre en su transacción): B entrenador, C su cliente en un grupo.
create function tests.entreno_base() returns void language plpgsql as $$
begin
  perform tests.as_user('A');
  perform public.set_training_roles(tests.uid('B'), true, false);
  perform tests.as_user('B');
  perform public.invite_client(tests.uid('C'));
  perform tests.as_user('C');
  perform public.respond_invite(tests.uid('B'), true);
  perform tests.as_user('B');
  insert into public.exercises (id, name, category, measure) values
    ('51000000-0000-0000-0000-000000000001', 'Mi press', 'empuje', 'kg');
  insert into public.plans (id, name, start_date) values
    ('52000000-0000-0000-0000-000000000001', 'Temporada', '2027-01-04');
  insert into public.plan_blocks (id, plan_id, position, name, goal, weeks) values
    ('53000000-0000-0000-0000-000000000001', '52000000-0000-0000-0000-000000000001', 0, 'Fuerza', 'fuerza', 4);
  insert into public.plan_sessions (id, block_id, weekday, kind, title) values
    ('54000000-0000-0000-0000-000000000001', '53000000-0000-0000-0000-000000000001', 0, 'gimnasio', 'Gimnasio');
  insert into public.session_exercises (id, session_id, position, exercise_id, sets, reps, load_kg, load_step) values
    ('55000000-0000-0000-0000-000000000001', '54000000-0000-0000-0000-000000000001', 0, '51000000-0000-0000-0000-000000000001', 3, 8, 40, 2.5);
end $$;

create function tests.test_430_subida_por_semana() returns setof text language plpgsql as $$
begin
  perform tests.entreno_base();
  perform tests.as_user('B');
  return next lives_ok($q$ select public.copy_plan('52000000-0000-0000-0000-000000000001', tests.uid('C'), null, null) $q$, 'B asigna una copia a C');
  return next throws_ok($q$ update public.session_exercises set load_step = 60 where id = '55000000-0000-0000-0000-000000000001' $q$, '23514', null,
    'una subida de 60 no vale');
  perform tests.as_user('C');
  return next is((select load_step from public.session_exercises), 2.5, 'la copia de C lleva la subida');
  update public.session_exercises set load_step = 0 where true;
  return next is((select load_step from public.session_exercises), 2.5, 'y C no la cambia');
end $$;
