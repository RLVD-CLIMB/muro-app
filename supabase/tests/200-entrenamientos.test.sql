-- Entrenamientos: roles, clientes, grupos, planes, registro y chat.
-- A = admin, B = entrenador, C = cliente de B, E = sin unirse (no miembro).
-- D (creado aquí) = miembro que no es cliente de B.

create function tests.setup_200_entrenamientos() returns setof text language plpgsql as $$
begin
  perform tests.as_owner();
  insert into auth.users (id, email, email_confirmed_at) values
    ('00000000-0000-0000-0000-0000000000f1', 'f@test.invalid', now());
  insert into public.profiles (id, display_name) values ('00000000-0000-0000-0000-0000000000f1', 'Dani');
end $$;

create function tests.test_200_roles() returns setof text language plpgsql as $$
begin
  perform tests.as_user('B');
  return next throws_ok($q$ select public.set_training_roles(tests.uid('B'), true, false) $q$, '42501', null,
    'un miembro no se da el rol de entrenador');
  return next throws_ok($q$ update public.profiles set is_coach = true where id = tests.uid('B') $q$, '42501', null,
    'ni lo cambia a mano');
  perform tests.as_user('A');
  return next lives_ok($q$ select public.set_training_roles(tests.uid('B'), true, false) $q$, 'el admin hace entrenador a B');
  return next ok((select is_coach and not is_self_coached from public.profiles where id = tests.uid('B')), 'y queda guardado');
  perform tests.as_user('C');
  return next lives_ok($q$ update public.profiles set training_consent_at = now() where id = tests.uid('C') $q$,
    'cada uno marca su permiso de datos');
  return next lives_ok($q$ update public.profiles set training_consent_asked_at = now() where id = tests.uid('C') $q$,
    'y que ya se le preguntó');
end $$;

create function tests.test_200_clientes() returns setof text language plpgsql as $$
begin
  perform tests.as_user('A');
  perform public.set_training_roles(tests.uid('B'), true, false);
  perform tests.as_user('C');
  return next throws_ok($q$ select public.invite_client(tests.uid('B')) $q$, '42501', null, 'quien no es entrenador no invita');
  perform tests.as_user('B');
  return next throws_ok($q$ select public.invite_client(tests.uid('E')) $q$, 'P0001', null, 'solo se invita a miembros');
  return next lives_ok($q$ select public.invite_client(tests.uid('C')) $q$, 'B invita a C');
  return next throws_ok($q$ insert into public.coach_clients (coach_id, client_id, status) values (tests.uid('B'), tests.uid('D'), 'activo') $q$,
    '42501', null, 'el vínculo no se crea a mano');
  perform tests.as_user('C');
  return next ok((select status from public.coach_clients where coach_id = tests.uid('B')) = 'invitado', 'C ve la invitación');
  return next lives_ok($q$ select public.respond_invite(tests.uid('B'), true) $q$, 'C acepta');
  return next ok((select status from public.coach_clients where coach_id = tests.uid('B')) = 'activo', 'ya es cliente');
  perform tests.as_user('A');
  return next ok((select count(*) from public.coach_clients where coach_id = tests.uid('B')) = 0, 'el admin no ve vínculos ajenos');
  perform tests.as_user('C');
  return next lives_ok($q$ select public.end_coaching(tests.uid('B')) $q$, 'C puede dejarlo');
  return next ok((select status from public.coach_clients where coach_id = tests.uid('B')) = 'terminado', 'y queda terminado');
end $$;

-- Deja a B entrenador con C de cliente, un grupo con C y un plan para el grupo
create function tests.entreno_base() returns void language plpgsql as $$
begin
  perform tests.as_user('A');
  perform public.set_training_roles(tests.uid('B'), true, false);
  perform tests.as_user('B');
  perform public.invite_client(tests.uid('C'));
  perform tests.as_user('C');
  perform public.respond_invite(tests.uid('B'), true);
  perform tests.as_user('B');
  insert into public.training_groups (id, name) values ('50000000-0000-0000-0000-000000000001', 'Martes');
  insert into public.training_group_members (group_id, client_id) values ('50000000-0000-0000-0000-000000000001', tests.uid('C'));
  insert into public.exercises (id, name, category, measure) values
    ('51000000-0000-0000-0000-000000000001', 'Mi suspensión', 'dedos', 'kg');
  insert into public.plans (id, name, start_date, group_id) values
    ('52000000-0000-0000-0000-000000000001', 'Temporada', '2027-01-04', '50000000-0000-0000-0000-000000000001');
  insert into public.plan_blocks (id, plan_id, position, name, goal, weeks) values
    ('53000000-0000-0000-0000-000000000001', '52000000-0000-0000-0000-000000000001', 0, 'Fuerza', 'fuerza', 4);
  insert into public.plan_sessions (id, block_id, weekday, kind, title) values
    ('54000000-0000-0000-0000-000000000001', '53000000-0000-0000-0000-000000000001', 0, 'dedos', 'Dedos máx');
  insert into public.session_exercises (session_id, position, exercise_id, sets, work_s) values
    ('54000000-0000-0000-0000-000000000001', 0, '51000000-0000-0000-0000-000000000001', 5, 10);
end $$;

create function tests.test_200_planes() returns setof text language plpgsql as $$
begin
  perform tests.entreno_base();
  perform tests.as_user('B');
  return next throws_ok($q$ insert into public.training_group_members (group_id, client_id)
    values ('50000000-0000-0000-0000-000000000001', tests.uid('D')) $q$, '42501', null, 'no se mete en un grupo a quien no es cliente');
  return next throws_ok($q$ insert into public.plans (name, start_date, client_id) values ('Otro', '2027-01-04', tests.uid('D')) $q$,
    '42501', null, 'ni se le asigna un plan');
  return next ok((select count(*) from public.exercises where owner_id is null) >= 30, 'hay biblioteca base');

  perform tests.as_user('C');
  return next ok((select count(*) from public.plans) = 1, 'C ve el plan de su grupo');
  return next ok((select count(*) from public.plan_sessions) = 1 and (select count(*) from public.session_exercises) = 1,
    'con sus sesiones y ejercicios');
  return next ok((select count(*) from public.exercises where owner_id = tests.uid('B')) = 1, 'y los ejercicios de B que usa');
  update public.plans set name = 'Mío' where true;
  return next ok((select name from public.plans) = 'Temporada', 'C no cambia el plan');
  return next throws_ok($q$ insert into public.plans (name, start_date) values ('Mío', '2027-01-04') $q$, '42501', null,
    'sin rol, C no crea planes');

  perform tests.as_user('D');
  return next ok((select count(*) from public.plans) = 0 and (select count(*) from public.plan_sessions) = 0, 'D no ve planes ajenos');
  return next ok((select count(*) from public.exercises where owner_id is not null) = 0, 'ni ejercicios ajenos');
  perform tests.as_anon();
  return next throws_ok('select * from public.plans', '42501', null, 'un visitante no ve planes');

  -- Personalizar: copia solo para C
  perform tests.as_user('B');
  return next lives_ok($q$ select public.copy_plan('52000000-0000-0000-0000-000000000001', tests.uid('C'), null, null) $q$,
    'B personaliza el plan para C');
  return next ok((select count(*) from public.plans where client_id = tests.uid('C')
    and parent_plan_id = '52000000-0000-0000-0000-000000000001') = 1, 'la copia apunta al plan del grupo');
  return next ok((select count(*) from public.session_exercises) = 2, 'con sus ejercicios copiados');

  -- Al dejarlo, C sale del grupo
  perform tests.as_user('C');
  perform public.end_coaching(tests.uid('B'));
  return next ok((select count(*) from public.plans where group_id is not null) = 0, 'al dejarlo, C ya no ve el plan del grupo');
end $$;

create function tests.test_200_autoentreno() returns setof text language plpgsql as $$
begin
  perform tests.as_user('A');
  perform public.set_training_roles(tests.uid('C'), false, true);
  perform tests.as_user('C');
  return next lives_ok($q$ insert into public.plans (name, start_date, client_id) values ('Mío', '2027-01-04', tests.uid('C')) $q$,
    'con autoentrenamiento, C se hace su plan');
  return next throws_ok($q$ insert into public.plans (name, start_date, client_id) values ('Para D', '2027-01-04', tests.uid('D')) $q$,
    '42501', null, 'pero no para otros');
  return next throws_ok($q$ select public.invite_client(tests.uid('D')) $q$, '42501', null, 'ni invita clientes');
end $$;

create function tests.test_200_registro_y_chat() returns setof text language plpgsql as $$
declare
  log_id uuid;
begin
  perform tests.entreno_base();
  perform tests.as_user('C');
  insert into public.session_logs (plan_session_id, plan_id, week, scheduled_date, date, done, rpe)
    values ('54000000-0000-0000-0000-000000000001', '52000000-0000-0000-0000-000000000001', 1, '2027-01-04', '2027-01-05', true, 8)
    returning id into log_id;
  insert into public.exercise_logs (session_log_id, exercise_id, date, value, rpe)
    values (log_id, '51000000-0000-0000-0000-000000000001', '2027-01-05', 18, 8);
  return next throws_ok($q$ insert into public.exercise_logs (exercise_id, date, value, rpe)
    values ('51000000-0000-0000-0000-000000000001', '2027-01-05', 18, 11) $q$, '23514', null, 'el esfuerzo va de 1 a 10');
  insert into public.messages (coach_id, client_id, body) values (tests.uid('B'), tests.uid('C'), 'Hecho, me costó');
  return next throws_ok($q$ insert into public.messages (coach_id, client_id, body, attachments)
    values (tests.uid('B'), tests.uid('C'), 'fotos', '[1,2,3,4,5]') $q$, '23514', null, 'como mucho cuatro adjuntos por mensaje');

  perform tests.as_user('B');
  return next ok((select count(*) from public.session_logs) = 1 and (select value from public.exercise_logs) = 18,
    'el entrenador ve el registro de su cliente');
  return next ok((select count(*) from public.messages) = 1, 'y el mensaje');
  return next lives_ok($q$ insert into public.messages (coach_id, client_id, body) values (tests.uid('B'), tests.uid('C'), '¡Bien!') $q$,
    'y contesta');
  return next lives_ok(format($q$ insert into public.messages (coach_id, client_id, session_log_id, body)
    values (tests.uid('B'), tests.uid('C'), %L, 'Sobre esta sesión') $q$, log_id), 'también sobre una sesión de su cliente');
  return next throws_ok($q$ insert into public.messages (coach_id, client_id, session_log_id, body)
    values (tests.uid('B'), tests.uid('C'), gen_random_uuid(), 'x') $q$, '42501', null, 'pero no sobre sesiones de otros');
  update public.exercise_logs set value = 99 where true;
  perform tests.as_user('C');
  return next ok((select value from public.exercise_logs) = 18, 'el entrenador no cambia las marcas del cliente');

  perform tests.as_user('D');
  return next ok((select count(*) from public.session_logs) = 0 and (select count(*) from public.messages) = 0,
    'nadie más ve registros ni mensajes');
  return next throws_ok($q$ insert into public.messages (coach_id, client_id, body) values (tests.uid('B'), tests.uid('C'), 'hola') $q$,
    '42501', null, 'ni escribe en un chat ajeno');

  perform tests.as_user('C');
  perform public.end_coaching(tests.uid('B'));
  perform tests.as_user('B');
  return next ok((select count(*) from public.session_logs) = 0, 'al terminar, el entrenador deja de ver el registro');
end $$;

create function tests.test_200_auditoria() returns setof text language plpgsql as $$
begin
  perform tests.entreno_base();
  -- Dos entrenadores que se entrenan entre sí: dejarlo termina los dos vínculos
  perform tests.as_user('A');
  perform public.set_training_roles(tests.uid('C'), true, false);
  perform tests.as_user('C');
  perform public.invite_client(tests.uid('B'));
  perform tests.as_user('B');
  perform public.respond_invite(tests.uid('C'), true);
  return next lives_ok($q$ select public.end_coaching(tests.uid('C')) $q$, 'con vínculos en los dos sentidos, dejarlo funciona');
  return next ok((select count(*) from public.coach_clients where status = 'activo') = 0, 'y termina los dos');

  -- Quitar el rol de entrenador corta el acceso
  perform tests.as_user('B');
  perform public.invite_client(tests.uid('C'));
  perform tests.as_user('C');
  perform public.respond_invite(tests.uid('B'), true);
  perform tests.as_user('B');
  insert into public.training_group_members (group_id, client_id) values ('50000000-0000-0000-0000-000000000001', tests.uid('C'));
  perform tests.as_user('A');
  perform public.set_training_roles(tests.uid('B'), false, false);
  perform tests.as_user('B');
  return next ok((select count(*) from public.coach_clients where status = 'activo') = 0, 'sin el rol, sus vínculos terminan');
  return next ok((select count(*) from public.training_group_members) = 0, 'y sus grupos se vacían');

  -- Un plan para un cliente que ya no lo es no se edita
  perform tests.as_user('A');
  perform public.set_training_roles(tests.uid('B'), true, false);
  perform tests.as_user('B');
  return next throws_ok($q$ insert into public.plans (name, start_date, client_id) values ('X', '2027-01-04', tests.uid('C')) $q$,
    '42501', null, 'no hace planes para quien ya no es su cliente');

  -- Las marcas no cuelgan de sesiones ajenas
  perform tests.as_owner();
  insert into public.session_logs (id, client_id, date, done) values ('55000000-0000-0000-0000-000000000001', tests.uid('C'), '2027-01-05', true);
  perform tests.as_user('D');
  return next throws_ok($q$ insert into public.exercise_logs (session_log_id, exercise_id, date, value)
    values ('55000000-0000-0000-0000-000000000001', '51000000-0000-0000-0000-000000000001', '2027-01-05', 1) $q$,
    '42501', null, 'una marca no cuelga de la sesión de otro');

  -- Borrar a un entrenador cuyos ejercicios usan sus clientes
  perform tests.as_owner();
  insert into public.exercise_logs (client_id, exercise_id, date, value)
    values (tests.uid('C'), '51000000-0000-0000-0000-000000000001', '2027-01-05', 20);
  perform tests.as_user('A');
  return next lives_ok($q$ select public.delete_user(tests.uid('B'), public.create_generic_user('Antiguo')) $q$, 'se puede borrar a un entrenador');
  perform tests.as_owner();
  return next ok((select owner_id is null from public.exercises where id = '51000000-0000-0000-0000-000000000001'),
    'su ejercicio con marcas de otros pasa a la biblioteca base');
end $$;

create function tests.test_200_sesion_a_medias() returns setof text language plpgsql as $$
begin
  perform tests.entreno_base();
  perform tests.as_user('C');
  return next lives_ok($q$ insert into public.session_logs (id, plan_session_id, plan_id, week, scheduled_date, date, done, partial)
    values ('55000000-0000-0000-0000-0000000000a1', '54000000-0000-0000-0000-000000000001', '52000000-0000-0000-0000-000000000001', 1, '2027-01-04', '2027-01-05', false, true) $q$,
    'C deja una sesión a medias');
  return next throws_ok($q$ update public.session_logs set done = true where id = '55000000-0000-0000-0000-0000000000a1' $q$,
    '23514', null, 'pero no puede estar a medias y hecha a la vez');
  return next lives_ok($q$ update public.session_logs set done = true, partial = false where id = '55000000-0000-0000-0000-0000000000a1' $q$,
    'al terminarla pasa a hecha');
  perform tests.as_user('B');
  return next ok((select count(*) from public.session_logs where id = '55000000-0000-0000-0000-0000000000a1') = 1,
    'el entrenador la ve');
end $$;

create function tests.test_200_metodos_del_libro() returns setof text language plpgsql as $$
begin
  perform tests.entreno_base();
  perform tests.as_user('B');
  return next lives_ok($q$ insert into public.session_exercises (session_id, position, exercise_id, sets, sets_max, reps, reps_max, ce_max, section)
    select '54000000-0000-0000-0000-000000000001', 40, id, 3, 5, 8, 10, 12, 'compensatorio' from public.exercises where owner_id is null limit 1 $q$,
    'rangos y carácter de esfuerzo válidos');
  return next throws_ok($q$ insert into public.session_exercises (session_id, position, exercise_id, sets, sets_max)
    select '54000000-0000-0000-0000-000000000001', 41, id, 5, 3 from public.exercises where owner_id is null limit 1 $q$,
    '23514', null, 'el máximo de series no puede ser menor');
  return next throws_ok($q$ insert into public.session_exercises (session_id, position, exercise_id, reps, ce_max)
    select '54000000-0000-0000-0000-000000000001', 42, id, 10, 8 from public.exercises where owner_id is null limit 1 $q$,
    '23514', null, 'las posibles no pueden ser menos que las hechas');
  return next throws_ok($q$ insert into public.session_exercises (session_id, position, exercise_id, section)
    select '54000000-0000-0000-0000-000000000001', 43, id, 'otra' from public.exercises where owner_id is null limit 1 $q$,
    '23514', null, 'sección desconocida');
  return next lives_ok($q$ update public.profiles set climb_level = 'intermedio' where id = auth.uid() $q$, 'cada uno pone su nivel');
  return next throws_ok($q$ update public.profiles set climb_level = 'experto' where id = auth.uid() $q$, '23514', null, 'nivel desconocido');
  return next ok((select count(*) from public.exercises where owner_id is null and evidence <> '') >= 8, 'la biblioteca base trae notas de evidencia');
end $$;

create function tests.test_200_ce_por_serie() returns setof text language plpgsql as $$
begin
  perform tests.entreno_base();
  perform tests.as_user('B');
  return next lives_ok($q$ insert into public.exercise_logs (exercise_id, date, sets_done)
    select id, '2027-01-04', '[{"d":10,"p":14},{"d":9,"p":null}]' from public.exercises where owner_id is null limit 1 $q$,
    'se apunta el esfuerzo serie a serie');
  return next throws_ok($q$ insert into public.exercise_logs (exercise_id, date, sets_done)
    select id, '2027-01-04', '{"d":10}' from public.exercises where owner_id is null limit 1 $q$,
    '23514', null, 'tiene que ser una lista');
  return next throws_ok($q$ insert into public.exercise_logs (exercise_id, date, sets_done)
    select id, '2027-01-04', (select jsonb_agg(1) from generate_series(1, 51)) from public.exercises where owner_id is null limit 1 $q$,
    '23514', null, 'como mucho 50 series');
  return next ok((select count(*) from public.exercises where owner_id is null and capacity = 'potencia') >= 2, 'la biblioteca dice qué es potencia');
end $$;

-- El entrenador mueve una sesión de su cliente, y nada más que eso
create function tests.test_200_mover_sesion() returns setof text language plpgsql as $$
declare
  s uuid := '54000000-0000-0000-0000-000000000001'; -- lunes, plan del grupo desde el 2027-01-04, 4 semanas
begin
  perform tests.entreno_base();
  perform tests.as_user('B');
  return next lives_ok(format($q$ select public.move_session(tests.uid('C'), %L, 2, '2027-01-14') $q$, s), 'B pasa la sesión de C al jueves');
  return next ok((select count(*) from public.session_logs where client_id = tests.uid('C') and plan_session_id = s and week = 2
    and plan_id = '52000000-0000-0000-0000-000000000001' and scheduled_date = '2027-01-11' and date = '2027-01-14' and not done) = 1,
    'queda movida, con su día previsto y sin hacer');
  return next lives_ok(format($q$ select public.move_session(tests.uid('C'), %L, 2, '2027-01-13') $q$, s), 'y la vuelve a mover');
  return next ok((select count(*) from public.session_logs) = 1 and (select date from public.session_logs) = '2027-01-13', 'sin repetirla');
  return next throws_ok(format($q$ select public.move_session(tests.uid('C'), %L, 2, '2027-02-20') $q$, s), '22023', null, 'no a cualquier fecha');
  return next throws_ok(format($q$ select public.move_session(tests.uid('C'), %L, 5, '2027-02-01') $q$, s), '42501', null, 'ni una semana que el plan no tiene');
  return next throws_ok(format($q$ select public.move_session(tests.uid('D'), %L, 2, '2027-01-14') $q$, s), '42501', null, 'ni a quien no entrena');
  update public.session_logs set date = '2027-01-15', comment = 'x' where true;
  return next ok((select date from public.session_logs) = '2027-01-13', 'el registro sigue sin poder tocarlo a mano');

  -- El cliente la hace: mandarla dos veces no la duplica (así se reenvía lo hecho sin cobertura)
  perform tests.as_user('C');
  for i in 1..2 loop
    insert into public.session_logs (plan_id, plan_session_id, week, scheduled_date, date, done, partial, rpe)
      values ('52000000-0000-0000-0000-000000000001', s, 2, '2027-01-11', '2027-01-13', true, false, 6)
      on conflict (client_id, plan_session_id, week) do update set date = excluded.date, done = excluded.done, partial = excluded.partial, rpe = excluded.rpe;
  end loop;
  return next ok((select count(*) from public.session_logs where done and rpe = 6) = 1, 'reenviar una sesión hecha no la duplica');
  return next throws_ok(format($q$ select public.move_session(tests.uid('C'), %L, 2, '2027-01-14') $q$, s), '42501', null, 'el cliente no usa esta vía');

  perform tests.as_user('B');
  return next throws_ok(format($q$ select public.move_session(tests.uid('C'), %L, 2, '2027-01-14') $q$, s), '22023', null, 'lo ya hecho no se mueve');
  perform tests.as_anon();
  return next throws_ok(format($q$ select public.move_session(tests.uid('C'), %L, 2, '2027-01-14') $q$, s), '42501', null, 'sin sesión no');
  perform tests.as_user('C');
  perform public.end_coaching(tests.uid('B'));
  perform tests.as_user('B');
  return next throws_ok(format($q$ select public.move_session(tests.uid('C'), %L, 3, '2027-01-19') $q$, s), '42501', null, 'al terminar, B ya no mueve nada');
end $$;
