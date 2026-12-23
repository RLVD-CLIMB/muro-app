-- Lo de una pared privada no se lee sin su código, y cada uno puede borrar su cuenta.
create function tests.test_340_ascensiones_y_personas() returns setof text language plpgsql as $$
begin
  perform tests.as_owner();
  return next hasnt_function('public'::name, 'guest_wall'::name, 'un visitante ya no puede pedir la pared del grupo');
  return next hasnt_function('public'::name, 'guest_sample'::name, 'ni la muestra por cercanía');
  update public.wall_versions set is_private = true where id = tests.id('V1');
  insert into public.ascents (problem_id, user_id, stars, grade) values (tests.id('PR1'), tests.uid('B'), 3, 10), (tests.id('PR1'), tests.uid('C'), 3, 10);
  insert into public.subscriptions (user_id, plans) values (tests.uid('B'), '{basica}'), (tests.uid('C'), '{basica}')
    on conflict (user_id) do update set plans = excluded.plans;
  delete from public.wall_access where user_id in (tests.uid('B'), tests.uid('C'));

  perform tests.as_user('B');
  return next is((select count(*)::int from public.ascents where user_id = tests.uid('C')), 0, 'con Básica y sin código no ve las ascensiones de otros');
  return next is((select count(*)::int from public.ascents where problem_id = tests.id('PR1')), 1, 'las suyas sí');
  return next is((select count(*)::int from public.profiles where id = tests.uid('C')), 0, 'ni quién es la otra persona');

  perform tests.as_owner();
  insert into public.wall_access (user_id, version_id) values (tests.uid('B'), tests.id('V1')), (tests.uid('C'), tests.id('V1'));
  perform tests.as_user('B');
  return next is((select count(*)::int from public.ascents where problem_id = tests.id('PR1')), 2, 'con el código ve las de todos');
  return next is((select count(*)::int from public.profiles where id = tests.uid('C')), 1, 'y a quien comparte la pared');

  perform tests.as_owner();
  delete from public.wall_access where user_id in (tests.uid('B'), tests.uid('C'));
  insert into public.coach_clients (coach_id, client_id) values (tests.uid('B'), tests.uid('C'));
  perform tests.as_user('C');
  return next is((select count(*)::int from public.profiles where id = tests.uid('B')), 1, 'quien recibe una invitación ve a su entrenador');
  perform tests.as_user('A');
  return next ok((select count(*) from public.profiles where id in (tests.uid('B'), tests.uid('C'))) = 2, 'el admin ve a todos');
end $$;

create function tests.test_350_borrar_mi_cuenta() returns setof text language plpgsql as $$
declare
  anon_id uuid;
begin
  perform tests.as_anon();
  return next throws_ok($q$ select public.delete_my_account() $q$, '42501', null, 'sin sesión, no');
  perform tests.as_user('A');
  return next throws_ok($q$ select public.delete_my_account() $q$, 'P0001', 'Un administrador no puede borrar su cuenta', 'un admin, tampoco');
  perform tests.as_user('B');
  return next throws_ok(format($q$ select private.erase_user(%L, null) $q$, tests.uid('C')), '42501', null, 'nadie borra a otro por dentro');
  return next lives_ok($q$ select public.delete_my_account() $q$, 'un miembro borra la suya');

  perform tests.as_owner();
  return next is((select count(*)::int from public.profiles where id = tests.uid('B')), 0, 'sin perfil');
  return next is((select count(*)::int from auth.users where id = tests.uid('B')), 0, 'sin cuenta');
  select setter_id into anon_id from public.problems where id = tests.id('PR1');
  return next is((select display_name from public.profiles where id = anon_id and is_generic), 'Escalador anónimo', 'su bloque sigue, sin su nombre');

  -- Con ascensiones en una pared ya archivada
  insert into public.ascents (problem_id, user_id, stars, grade) values (tests.id('PR1'), tests.uid('C'), 3, 10);
  perform set_config('muro.publishing', 'on', true);
  update public.wall_versions set is_active = false where id = tests.id('V1');
  perform set_config('muro.publishing', '', true);
  perform tests.as_user('C');
  return next lives_ok($q$ select public.delete_my_account() $q$, 'otra persona, con ascensiones en una pared archivada');
  perform tests.as_owner();
  return next is((select count(*)::int from public.profiles where id = tests.uid('C')), 0, 'también se borra');
  return next is((select repeats from public.problems where id = tests.id('PR1')), 0, 'y sus repeticiones dejan de contar');
end $$;
