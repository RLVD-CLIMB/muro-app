-- Cada cuenta, lo suyo: la gratuita entra con el código y apunta; crear y salir en Comunidad piden la Básica.
create function tests.test_470_tipos_de_cuenta() returns setof text language plpgsql as $$
declare
  other uuid := '10000000-0000-0000-0000-000000000009';
  other_problem uuid := '40000000-0000-0000-0000-000000000009';
  wall_code text;
begin
  perform tests.as_owner();
  update public.group_settings set require_code = false, paid_accounts = true;  -- la gratuita solo existe con el cobro encendido
  update public.wall_versions set is_private = true where id = tests.id('V1');
  delete from public.wall_access where version_id = tests.id('V1');
  select code into wall_code from public.wall_codes where version_id = tests.id('V1');
  perform set_config('muro.publishing', 'on', true);
  insert into public.wall_versions (id, name, is_active, published_at, site_id, is_private)
    values (other, 'Muro público', true, now(), '50000000-0000-0000-0000-000000000001', false);
  perform set_config('muro.publishing', '', true);
  insert into public.problems (id, version_id, setter_id, name, setter_grade) values (other_problem, other, tests.uid('B'), 'En el público', 10);
  insert into public.ascents (problem_id, user_id, stars, grade) values (tests.id('PR1'), tests.uid('C'), 3, 10), (other_problem, tests.uid('C'), 3, 10);

  perform tests.as_user('O');
  perform public.open_account('Olga');
  return next is((select count(*)::int from public.problems where id = tests.id('PR1')), 0, 'sin el código no ve la pared privada');
  return next is(public.redeem_wall_code(wall_code) ->> 'wall_id', tests.id('V1')::text, 'la cuenta gratuita entra con el código');
  return next is((select count(*)::int from public.ascents where problem_id = tests.id('PR1')), 1, 'ahí ve quién lo ha hecho');
  return next is((select count(*)::int from public.ascents where problem_id = other_problem), 0, 'el código de una pared no enseña a la gente de otra');
  return next lives_ok(format($q$ insert into public.ascents (problem_id, user_id, stars, grade) values (%L, %L, 3, 10) $q$, tests.id('PR1'), tests.uid('O')), 'apunta en la privada');
  return next throws_ok(format($q$ insert into public.problems (version_id, setter_id, name, setter_grade) values (%L, %L, 'Nuevo', 10) $q$, tests.id('V1'), tests.uid('O')), '42501', 'Hace falta la Básica para crear bloques', 'pero no crea');
  return next is((select a.unranked from public.ascents a where a.user_id = tests.uid('O')), true, 'ni cuenta en Comunidad');
  return next is((select a.unranked from public.ascents a where a.user_id = tests.uid('C') and a.problem_id = tests.id('PR1')), false, 'quien tiene la Básica, sí');

  perform tests.as_owner();
  update public.profiles set hide_ranking = true where id = tests.uid('C');
  delete from public.subscriptions where user_id = tests.uid('A');
  insert into public.wall_access (user_id, version_id) values (tests.uid('B'), tests.id('V1')) on conflict do nothing;
  insert into public.ascents (problem_id, user_id, stars, grade) values (tests.id('PR1'), tests.uid('A'), 3, 10);
  perform tests.as_user('B');
  return next is((select a.unranked from public.ascents a where a.user_id = tests.uid('C') and a.problem_id = tests.id('PR1')), true, 'salvo que haya elegido no salir');
  return next is((select a.unranked from public.ascents a where a.user_id = tests.uid('A')), false, 'el administrador cuenta siempre');

  perform tests.as_owner();
  insert into public.subscriptions (user_id, plans) values (tests.uid('O'), '{basica}');
  perform tests.as_user('O');
  return next is((select a.unranked from public.ascents a where a.user_id = tests.uid('O')), false, 'al pasar a la Básica, lo que ya había apuntado cuenta');
  return next is((select count(*)::int from public.ascents where problem_id = other_problem), 1, 'y ve también a la gente de los muros públicos');

  perform tests.as_owner();
  return next is(has_function_privilege('anon', 'public.unranked(public.ascents)', 'execute'), false, 'un visitante no lo pregunta');
end $$;
