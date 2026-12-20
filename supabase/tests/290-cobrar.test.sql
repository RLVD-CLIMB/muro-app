-- Cobrar: solo lo decide el principal; cambiar las suscripciones no lo apaga.
create function tests.test_290_cobrar() returns setof text language plpgsql as $$
begin
  perform tests.as_owner();
  update public.profiles set is_owner = false where is_owner;
  update public.profiles set is_owner = true where id = tests.uid('A');
  update public.profiles set is_admin = true where id = tests.uid('C');
  return next ok(not (select charge from public.subscriptions where user_id = tests.uid('B')), 'de entrada no se cobra');

  perform tests.as_user('B');
  return next throws_ok(format($q$ select public.set_charge(%L, true) $q$, tests.uid('B')), '42501', null, 'uno mismo no');
  perform tests.as_user('C');
  return next throws_ok(format($q$ select public.set_charge(%L, true) $q$, tests.uid('B')), '42501', null, 'un admin que no es el principal tampoco');

  perform tests.as_user('A');
  return next lives_ok(format($q$ select public.set_charge(%L, true) $q$, tests.uid('B')), 'el principal lo enciende');
  perform public.set_subscription(tests.uid('B'), '{entrenador}');
  return next ok((select charge from public.subscriptions where user_id = tests.uid('B')), 'cambiar de plan no lo apaga');
end $$;
