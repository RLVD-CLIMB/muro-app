-- Cuenta Gratis sin código del grupo. La muestra para visitantes, en 320-muestra-por-sitio.
create function tests.test_270_cuentas_abiertas() returns setof text language plpgsql as $$
begin
  perform tests.as_owner();
  update public.group_settings set require_code = false, paid_accounts = true;  -- la gratuita solo existe con el cobro encendido
  insert into public.ascents (problem_id, user_id, stars, grade) values (tests.id('PR1'), tests.uid('C'), 3, 10);

  perform tests.as_user('O');
  return next is((public.open_account('Olga')).display_name, 'Olga', 'entra sin código del grupo');
  return next is((select count(*)::int from public.subscriptions where user_id = tests.uid('O')), 0, 'sin Básica');
  return next is((select count(*)::int from public.wall_access where user_id = tests.uid('O')), 0, 'sin paredes privadas');
  return next is((select count(*)::int from public.ascents), 0, 'no ve las ascensiones de otros');
  return next is((select count(*)::int from public.profiles where id = tests.uid('C')), 0, 'ni perfiles de quien no ha creado bloques');
  return next is((select count(*)::int from public.profiles where id = tests.uid('B')), 1, 'sí el de quien creó un bloque que ve');
  return next lives_ok(format($q$ insert into public.ascents (problem_id, user_id, stars, grade) values (%L, %L, 3, 10) $q$, tests.id('PR1'), tests.uid('O')), 'apunta en un muro público');

  perform tests.as_user('B');
  return next ok((select count(*) from public.ascents) >= 2, 'quien está en el grupo las sigue viendo');

  perform tests.as_anon();
  return next is((select count(*)::int from public.problems), 0, 'un visitante no lee bloques de la tabla');
  return next throws_ok($q$ select public.open_account('X') $q$, '42501', null, 'sin sesión no hay cuenta');
end $$;
