-- Nadie mueve una ascensión suya a una pared que no puede ver.
create function tests.test_440_mover_una_ascension() returns setof text language plpgsql as $$
declare
  v uuid := '10000000-0000-0000-0000-000000000009';
  p uuid := '40000000-0000-0000-0000-000000000009';
begin
  perform tests.as_owner();
  perform set_config('muro.publishing', 'on', true);
  insert into public.wall_versions (id, name, is_active, published_at, site_id, is_private)
    values (v, 'Privada', true, now(), '50000000-0000-0000-0000-000000000001', true);
  perform set_config('muro.publishing', '', true);
  insert into public.problems (id, version_id, setter_id, name, setter_grade) values (p, v, tests.uid('B'), 'Escondido', 10);
  delete from public.wall_access where user_id = tests.uid('C');
  delete from public.subscriptions where user_id = tests.uid('C');

  perform tests.as_user('C');
  insert into public.ascents (problem_id, stars, grade) values (tests.id('PR1'), 3, 10);
  return next throws_ok(format($q$ insert into public.ascents (problem_id, stars, grade) values (%L, 1, 0) $q$, p),
    '42501', null, 'sin acceso no se apunta');
  return next throws_ok(format($q$ update public.ascents set problem_id = %L where user_id = auth.uid() $q$, p),
    '42501', null, 'ni moviendo una que ya tenía');
  return next lives_ok($q$ delete from public.ascents where user_id = auth.uid() $q$, 'borrar la suya sí puede');

  perform tests.as_owner();
  return next is((select repeats from public.problems where id = p), 0, 'el bloque privado no cambia');
  return next is((select count(*)::int from public.ascents where user_id = tests.uid('C')), 0, 'y la suya se borró');
end $$;
