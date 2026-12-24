-- Paredes privadas: sin código no se ve nada; con él, sí.
create function tests.test_260_codigos() returns setof text language plpgsql as $$
declare
  secret uuid;
  wall_code text;
begin
  perform tests.as_owner();
  insert into public.sites (name, kind, is_private, status) values ('Privado', 'rocodromo', true, 'aprobado') returning id into secret;
  update public.wall_versions set site_id = secret, is_private = true where id = tests.id('V1');
  delete from public.wall_access where version_id = tests.id('V1');
  select c.code into wall_code from public.wall_codes c where c.version_id = tests.id('V1');
  return next ok(wall_code ~ '^[0-9]{6}$', 'una pared publicada tiene código');

  perform tests.as_anon();
  return next is((select count(*)::int from public.problems where id = tests.id('PR1')), 0, 'un visitante no ve sus bloques');

  perform tests.as_user('B');
  return next is((select count(*)::int from public.wall_versions where id = tests.id('V1')), 0, 'sin código no se ve la pared');
  return next is((select count(*)::int from public.holds where id = tests.id('H1')), 0, 'ni sus presas');
  return next is((select count(*)::int from public.wall_codes), 0, 'un miembro no lee los códigos');
  return next throws_ok(format($q$ insert into public.ascents (problem_id, user_id) values (%L, %L) $q$, tests.id('PR1'), tests.uid('B')), '42501', null, 'ni apunta en ella');
  return next throws_ok(format($q$ select public.rotate_wall_code(%L) $q$, tests.id('V1')), '42501', null, 'ni cambia el código');
  return next is(public.redeem_wall_code('000000x'), null, 'un código malo no entra');
  return next is(public.redeem_wall_code(wall_code) ->> 'site', 'Privado', 'con el suyo entra');
  return next is((select count(*)::int from public.problems where id = tests.id('PR1')), 1, 'y ya ve los bloques');
  return next is((select count(*)::int from public.holds where id = tests.id('H1')), 1, 'y las presas');
  delete from public.wall_access where version_id = tests.id('V1');
  return next is((select count(*)::int from public.wall_versions where id = tests.id('V1')), 0, 'puede quitarla de sus sitios');

  perform tests.as_owner();
  delete from public.subscriptions where user_id = tests.uid('C');
  perform tests.as_user('C');
  return next is(public.redeem_wall_code(wall_code) ->> 'site', 'Privado', 'sin la Básica también entra');
  perform tests.as_user('O');
  return next throws_ok(format($q$ select public.redeem_wall_code(%L) $q$, wall_code), '42501', 'Hace falta iniciar sesión', 'sin cuenta, no');
end $$;
