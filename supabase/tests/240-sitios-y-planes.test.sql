-- Sitios y planes: sin Básica, solo lectura; nadie se da planes a sí mismo.
create function tests.test_240_sitios_y_planes() returns setof text language plpgsql as $$
begin
  perform tests.as_owner();
  update public.profiles set is_owner = false where is_owner;
  update public.profiles set is_owner = true where id = tests.uid('A');
  update public.profiles set is_admin = true where id = tests.uid('C');
  -- V1 en el sitio privado del grupo, con B ya dentro
  update public.wall_versions set site_id = private.home_site(), is_private = true where id = tests.id('V1');
  insert into public.wall_access (user_id, version_id) values (tests.uid('B'), tests.id('V1')) on conflict do nothing;
  insert into public.wall_versions (name) values ('Sin sitio');
  return next ok((select site_id from public.wall_versions where name = 'Sin sitio') = private.home_site(), 'la app antigua sigue creando paredes');
  return next is((select count(*) from public.subscriptions where user_id in (tests.uid('A'), tests.uid('B'), tests.uid('C')) and plans = array['basica']), 3::bigint, 'quien entra tiene la Básica');

  perform tests.as_user('B');
  return next is((select count(*) from public.subscriptions where user_id <> tests.uid('B')), 0::bigint, 'B no ve las de otros');
  return next throws_ok(format($q$ select public.set_subscription(%L, '{sitio}') $q$, tests.uid('B')), '42501', null, 'nadie se da planes');
  return next throws_ok(format($q$ update public.subscriptions set plans = '{sitio}' where user_id = %L $q$, tests.uid('B')), '42501', null, 'ni escribiendo en la tabla');

  perform tests.as_user('C');
  return next throws_ok(format($q$ select public.set_subscription(%L, '{}') $q$, tests.uid('B')), '42501', null, 'un admin que no es el principal tampoco');

  perform tests.as_user('A');
  return next throws_ok(format($q$ select public.set_subscription(%L, '{oro}') $q$, tests.uid('B')), '23514', null, 'solo planes que existen');
  return next lives_ok(format($q$ select public.set_subscription(%L, '{}') $q$, tests.uid('B')), 'el principal quita la Básica');

  perform tests.as_user('B');
  return next throws_ok(format($q$ insert into public.problems (version_id, setter_id, name, setter_grade) values (%L, %L, 'Nuevo', 10) $q$, tests.id('V1'), tests.uid('B')), '42501', 'Hace falta la Básica para crear bloques', 'sin Básica no crea');
  return next throws_ok(format($q$ select public.save_problem(null, 'Otro', 10::smallint, '', 'marked', '[{"hold_id":"%s","role":"start"},{"hold_id":"%s","role":"top"}]'::jsonb) $q$, tests.id('H1'), tests.id('H2')), '42501', 'Hace falta la Básica para crear bloques', 'tampoco con la función de guardar');
  return next throws_ok(format($q$ insert into public.ascents (problem_id, user_id, stars, grade) values (%L, %L, 3, 10) $q$, tests.id('PR1'), tests.uid('B')), '42501', 'Hace falta la Básica para apuntar en esta pared', 'ni apunta en un sitio privado');

  perform tests.as_owner();
  update public.wall_versions set is_private = false where id = tests.id('V1');
  perform tests.as_user('B');
  return next lives_ok(format($q$ insert into public.ascents (problem_id, user_id, stars, grade) values (%L, %L, 3, 10) $q$, tests.id('PR1'), tests.uid('B')), 'en un muro público basta la cuenta');

  perform tests.as_user('A');
  perform public.set_subscription(tests.uid('B'), '{entrenador}');
  perform tests.as_user('B');
  return next lives_ok(format($q$ insert into public.problems (version_id, setter_id, name, setter_grade) values (%L, %L, 'Con plan', 10) $q$, tests.id('V1'), tests.uid('B')), 'cualquier plan incluye la Básica');
end $$;
