-- El color de una fase se copia con el plan, y la copia de un borrador no es borrador.
create function tests.test_495_color_y_borrador() returns setof text language plpgsql as $$
begin
  perform tests.as_user('A');
  perform public.set_training_roles(tests.uid('B'), true, false);
  perform tests.as_user('B');
  perform public.invite_client(tests.uid('C'));
  perform tests.as_user('C');
  perform public.respond_invite(tests.uid('B'), true);
  perform tests.as_user('B');
  insert into public.plans (id, name, start_date, is_draft) values
    ('52000000-0000-0000-0000-000000000495', 'Borrador', '2027-01-04', true);
  insert into public.plan_blocks (id, plan_id, position, name, goal, weeks, color) values
    ('53000000-0000-0000-0000-000000000495', '52000000-0000-0000-0000-000000000495', 0, 'Fuerza', 'fuerza', 4, 25);
  return next throws_ok($q$ update public.plan_blocks set color = 360 where id = '53000000-0000-0000-0000-000000000495' $q$, '23514', null,
    'un color de 360 no vale');
  return next lives_ok($q$ select public.copy_plan('52000000-0000-0000-0000-000000000495', tests.uid('C'), null, null) $q$, 'B asigna un borrador a C');
  perform tests.as_user('C');
  return next is((select color from public.plan_blocks), 25::smallint, 'la copia de C lleva el color');
  return next is((select is_draft from public.plans), false, 'y no es borrador');
end $$;
