-- Días de escalada y cuestionario. A = admin, B = entrenador, C = cliente de B.

create function tests.entreno_a1() returns void language plpgsql as $$
begin
  perform tests.as_user('A');
  perform public.set_training_roles(tests.uid('B'), true, false);
  perform tests.as_user('B');
  perform public.invite_client(tests.uid('C'));
  perform tests.as_user('C');
  perform public.respond_invite(tests.uid('B'), true);
end $$;

create function tests.test_220_escalada() returns setof text language plpgsql as $$
begin
  perform tests.entreno_a1();
  perform tests.as_user('C');
  return next lives_ok($q$ insert into public.climb_logs (date, kind, place, items) values ('2027-01-09', 'bloque', 'Albarracín', '[{"g":5,"a":3,"s":true}]') $q$,
    'C apunta un día de bloque');
  return next throws_ok($q$ insert into public.climb_logs (client_id, date, kind, items) values (tests.uid('B'), '2027-01-09', 'bloque', '[{}]') $q$,
    '42501', null, 'no apunta en nombre de otro');
  return next throws_ok($q$ insert into public.climb_logs (date, kind, items) values ('2027-01-09', 'bloque', '[]') $q$,
    '23514', null, 'ni un día vacío');
  perform tests.as_user('B');
  return next ok((select count(*) from public.climb_logs where client_id = tests.uid('C')) = 1, 'su entrenador lo ve');
  perform tests.as_user('A');
  return next ok((select count(*) from public.climb_logs where client_id = tests.uid('C')) = 0, 'otros no');
end $$;

create function tests.test_220_cuestionario() returns setof text language plpgsql as $$
begin
  perform tests.entreno_a1();
  perform tests.as_user('C');
  return next lives_ok($q$ insert into public.athlete_profiles (data) values ('{"edad":2}') $q$, 'C guarda sus respuestas');
  perform tests.as_user('B');
  return next ok((select count(*) from public.athlete_profiles where user_id = tests.uid('C')) = 0, 'ni su entrenador las ve');
end $$;
