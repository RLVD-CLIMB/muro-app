-- Mensajes leídos, objetivo del cliente, objetivo propio y avisos en el móvil.
-- A = admin, B = entrenador, C = cliente de B.

create function tests.entreno_a1() returns void language plpgsql as $$
begin
  perform tests.as_user('A');
  perform public.set_training_roles(tests.uid('B'), true, false);
  perform tests.as_user('B');
  perform public.invite_client(tests.uid('C'));
  perform tests.as_user('C');
  perform public.respond_invite(tests.uid('B'), true);
end $$;

create function tests.test_210_leidos() returns setof text language plpgsql as $$
begin
  perform tests.entreno_a1();
  perform tests.as_user('C');
  return next lives_ok($q$ insert into public.message_reads (coach_id, client_id, read_at) values (tests.uid('B'), tests.uid('C'), now()) $q$,
    'C apunta hasta dónde ha leído');
  return next lives_ok($q$ insert into public.message_reads (coach_id, client_id, read_at) values (tests.uid('B'), tests.uid('C'), now())
    on conflict (user_id, coach_id, client_id) do update set read_at = excluded.read_at $q$, 'y lo actualiza');
  return next throws_ok($q$ insert into public.message_reads (user_id, coach_id, client_id, read_at) values (tests.uid('B'), tests.uid('B'), tests.uid('C'), now()) $q$,
    '42501', null, 'no apunta lecturas de otro');
  perform tests.as_user('A');
  return next ok((select count(*) from public.message_reads where client_id = tests.uid('C')) = 0, 'nadie ve las lecturas ajenas');
end $$;

create function tests.test_210_objetivo() returns setof text language plpgsql as $$
begin
  perform tests.entreno_a1();
  perform tests.as_user('B');
  return next lives_ok($q$ update public.coach_clients set goal = 'Hacer 7A' where client_id = tests.uid('C') $q$, 'B escribe el objetivo');
  return next ok((select goal from public.coach_clients where client_id = tests.uid('C')) = 'Hacer 7A', 'y queda guardado');
  return next throws_ok($q$ update public.coach_clients set status = 'terminado' where client_id = tests.uid('C') $q$,
    '42501', null, 'pero no cambia el estado a mano');
  perform tests.as_user('C');
  update public.coach_clients set goal = 'otro' where client_id = tests.uid('C');
  return next ok((select goal from public.coach_clients where client_id = tests.uid('C')) = 'Hacer 7A', 'el cliente no lo cambia');
end $$;

create function tests.test_210_color() returns setof text language plpgsql as $$
begin
  perform tests.entreno_a1();
  perform tests.as_user('B');
  insert into public.plans (id, name, start_date) values ('52000000-0000-0000-0000-000000000021', 'Plantilla', '2027-01-04');
  insert into public.plan_blocks (id, plan_id, position, name, goal, weeks) values
    ('53000000-0000-0000-0000-000000000021', '52000000-0000-0000-0000-000000000021', 0, 'Base', 'base', 4);
  return next lives_ok($q$ insert into public.plan_sessions (block_id, weekday, kind, title) values
    ('53000000-0000-0000-0000-000000000021', 0, 'color-0', 'Placa'), ('53000000-0000-0000-0000-000000000021', 1, 'color-345', 'Hombro') $q$,
    'un objetivo propio con su color');
  return next throws_ok($q$ insert into public.plan_sessions (block_id, weekday, kind, title) values
    ('53000000-0000-0000-0000-000000000021', 2, 'color-360', 'x') $q$, '23514', null, 'el tono va de 0 a 359');
end $$;

create function tests.test_210_avisos() returns setof text language plpgsql as $$
declare
  url text := 'https://web.push.apple.com/prueba-210';
  key text := repeat('a', 87);
  secret text := repeat('b', 22);
begin
  perform tests.as_user('C');
  return next lives_ok(format('select public.save_push_subscription(%L, %L, %L)', url, key, secret), 'C activa los avisos');
  return next throws_ok(format('select public.save_push_subscription(%L, %L, %L)', 'https://example.invalid/x', key, secret),
    '23514', null, 'solo direcciones de servicios de avisos conocidos');
  return next throws_ok(format('insert into public.push_subscriptions (endpoint, user_id, p256dh, auth) values (%L, tests.uid(''B''), %L, %L)', url || '2', key, secret),
    '42501', null, 'no se apunta a mano');
  perform tests.as_user('B');
  return next ok((select count(*) from public.push_subscriptions where endpoint = url) = 0, 'B no ve el aparato de C');
  perform public.save_push_subscription(url, key, secret);
  return next ok((select user_id from public.push_subscriptions where endpoint = url) = tests.uid('B'), 'un móvil compartido pasa a quien lo activa');
  perform tests.as_anon();
  return next throws_ok(format('select public.save_push_subscription(%L, %L, %L)', url, key, secret), '42501', null, 'sin sesión no');
end $$;
