-- Cuenta Gratis sin código del grupo, y la muestra para visitantes.
create function tests.test_270_cuentas_abiertas() returns setof text language plpgsql as $$
declare
  got jsonb;
begin
  perform tests.as_owner();
  update public.sites set lat = 43.0, lng = -3.0 where id = '50000000-0000-0000-0000-000000000001';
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
  got := public.guest_sample(43.001, -3.0);
  return next is(got ->> 'site', 'Muro de pruebas', 'a 100 m, el muro público');
  return next ok(jsonb_array_length(got -> 'problems') between 1 and 6, 'con como mucho 6 bloques');
  return next ok(jsonb_array_length(got -> 'wall' -> 'holds') >= 2, 'y sus presas');
  return next is(public.guest_sample(43.02, -3.0), null, 'a 2 km, nada');
  return next throws_ok($q$ select public.open_account('X') $q$, '42501', null, 'sin sesión no hay cuenta');

  perform tests.as_owner();
  update public.wall_versions set is_private = true where site_id = '50000000-0000-0000-0000-000000000001';
  perform tests.as_anon();
  return next is(public.guest_sample(43.001, -3.0), null, 'si es privado, nada');

  -- La pared del sitio del grupo (el primero) sale sin ubicación, aunque sea privado
  perform tests.as_owner();
  update public.wall_versions set site_id = (select id from public.sites order by created_at, id limit 1)
    where is_active and site_id = '50000000-0000-0000-0000-000000000001';
  perform tests.as_anon();
  got := public.guest_wall();
  return next ok(coalesce(jsonb_array_length(got -> 'problems'), 0) <= 6, 'sin ubicación, como mucho 6 bloques');
  perform tests.as_owner();
  return next is((got -> 'wall' -> 'version' ->> 'site_id')::uuid, (select id from public.sites order by created_at, id limit 1), 'del sitio del grupo');
end $$;
