-- «Activar cuentas de pago» y «Quiero este plan». A es el administrador principal; B pide; C mira desde fuera.
create function tests.pay_start(value boolean default true) returns void language plpgsql as $$
begin
  perform tests.as_owner();
  update public.profiles set is_owner = false where is_owner;
  update public.profiles set is_owner = true where id = tests.uid('A');
  update public.group_settings set paid_accounts = value;
end $$;
create function tests.pay_asked() returns text language sql security definer as $$
  select coalesce(string_agg(plan, ',' order by plan), '') from public.plan_requests where user_id = tests.uid('B')
$$;

create function tests.test_520_el_interruptor() returns setof text language plpgsql as $$
begin
  perform tests.pay_start(false);
  return next is((select column_default from information_schema.columns where table_schema = 'public' and table_name = 'group_settings' and column_name = 'paid_accounts'), 'false', 'nace apagado');
  perform tests.as_user('B');
  return next ok(not public.paid_accounts(), 'cualquiera con cuenta sabe cómo está');
  return next throws_ok($q$ select public.set_paid_accounts(true) $q$, '42501', null, 'pero no lo cambia');
  return next throws_ok($q$ insert into public.plan_requests (plan) values ('entrenador') $q$, '42501', null, 'apagado no se pide ningún plan');
  perform tests.as_owner();
  update public.profiles set is_admin = true where id = tests.uid('C');
  perform tests.as_user('C');
  return next throws_ok($q$ select public.set_paid_accounts(true) $q$, '42501', null, 'otro administrador tampoco lo cambia');
  perform tests.as_user('A');
  perform public.set_paid_accounts(true);
  perform tests.as_user('B');
  return next ok(public.paid_accounts(), 'el principal, sí');
  return next lives_ok($q$ insert into public.plan_requests (plan) values ('entrenador') $q$, 'y entonces se pide');
  perform tests.as_anon();
  return next throws_ok($q$ select public.paid_accounts() $q$, '42501', null, 'sin cuenta, no');
end $$;

create function tests.test_520_pedir() returns setof text language plpgsql as $$
begin
  perform tests.pay_start();
  perform tests.as_user('B');
  insert into public.plan_requests (plan) values ('entrenador');
  return next throws_ok($q$ insert into public.plan_requests (plan) values ('entrenador') $q$, '23505', null, 'una vez cada plan');
  return next throws_ok($q$ insert into public.plan_requests (plan) values ('basica') $q$, '42501', null, 'el que ya se tiene, no');
  return next throws_ok($q$ insert into public.plan_requests (plan) values ('oro') $q$, '23514', null, 'ni uno inventado');
  return next throws_ok($q$ insert into public.plan_requests (user_id, plan) values (tests.uid('C'), 'sitio') $q$, '42501', null, 'ni en nombre de otra persona');
  return next throws_ok($q$ insert into public.plan_requests (plan, created_at) values ('sitio', '2020-01-01') $q$, '42501', null, 'ni con otra fecha');
  perform tests.as_user('O');
  return next throws_ok($q$ insert into public.plan_requests (plan) values ('sitio') $q$, '42501', null, 'sin perfil, tampoco');
  return next is(tests.pay_asked(), 'entrenador', 'queda uno');
end $$;

create function tests.test_520_quien_lo_ve() returns setof text language plpgsql as $$
begin
  perform tests.pay_start();
  update public.profiles set is_admin = true where id = tests.uid('C');
  perform tests.as_user('B');
  insert into public.plan_requests (plan) values ('entrenador'), ('sitio');
  perform tests.as_user('C');
  return next is((select count(*)::int from public.plan_requests), 0, 'ni otro administrador ve lo que pide la gente');
  delete from public.plan_requests;
  return next is(tests.pay_asked(), 'entrenador,sitio', 'ni lo borra');
  perform tests.as_user('A');
  return next is((select count(*)::int from public.plan_requests where user_id = tests.uid('B')), 2, 'el principal, sí');
  delete from public.plan_requests where user_id = tests.uid('B') and plan = 'sitio';
  return next is(tests.pay_asked(), 'entrenador', 'y puede descartarlo');
  perform tests.as_user('B');
  delete from public.plan_requests;
  return next is(tests.pay_asked(), '', 'quien lo pidió, retirarlo');
  perform tests.as_anon();
  return next throws_ok($q$ select count(*) from public.plan_requests $q$, '42501', null, 'sin cuenta, nada');
end $$;

create function tests.test_520_al_activarlo_deja_de_estar_pedido() returns setof text language plpgsql as $$
begin
  perform tests.pay_start();
  delete from public.subscriptions where user_id = tests.uid('B');
  perform tests.as_user('B');
  insert into public.plan_requests (plan) values ('basica'), ('entrenador'), ('sitio');
  perform tests.as_user('A');
  perform public.set_subscription(tests.uid('B'), '{entrenador}');
  return next is(tests.pay_asked(), 'sitio', 'el activado ya no espera, ni la Básica, que va con cualquiera');
  perform public.set_charge(tests.uid('B'), true);
  return next is(tests.pay_asked(), 'sitio', 'el resto sigue');
  perform tests.as_user('B');
  perform public.delete_my_account();
  return next is(tests.pay_asked(), '', 'y se va con la cuenta');
end $$;
