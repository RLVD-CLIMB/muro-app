-- Contraseña provisional puesta por el admin. Datos de partida en fixture.sql.

create function tests.principal() returns void language plpgsql as $$
begin
  perform tests.as_owner();
  update public.profiles set is_owner = false where is_owner;
  update public.profiles set is_owner = true where id = tests.uid('A');
end $$;

create function tests.vale(who text, pw text) returns boolean language sql as $$
  select encrypted_password = extensions.crypt(pw, encrypted_password) from auth.users where id = tests.uid(who)
$$;

create function tests.test_120_quien_puede() returns setof text language plpgsql as $$
begin
  perform tests.principal();
  perform tests.as_user('C');
  return next throws_ok(format($q$ select public.reset_password(%L, 'provisional1') $q$, tests.uid('B')),
    '42501', 'Solo el admin puede restablecer contraseñas', 'un miembro no');
  return next throws_ok(format($q$ update public.profiles set must_change_password = false where id = %L $q$, tests.uid('C')),
    '42501', null, 'ni se quita la marca a mano');
  perform tests.as_anon();
  return next throws_ok(format($q$ select public.reset_password(%L, 'provisional1') $q$, tests.uid('B')), '42501', null, 'ni un visitante');
  perform tests.as_user('A');
  return next throws_ok(format($q$ select public.reset_password(%L, 'provisional1') $q$, tests.uid('A')),
    'P0001', 'La tuya se cambia desde tu perfil', 'ni la propia');
  return next throws_ok(format($q$ select public.reset_password(%L, 'corta') $q$, tests.uid('B')),
    'P0001', 'La contraseña debe tener entre 8 y 72 caracteres', 'ni una corta');
  perform public.set_admin(tests.uid('B'), true);
  perform public.set_admin(tests.uid('C'), true);
  perform tests.as_user('B');
  return next throws_ok(format($q$ select public.reset_password(%L, 'provisional1') $q$, tests.uid('C')),
    'P0001', 'No puedes restablecer la contraseña de un administrador', 'un admin no toca a otro');
  return next throws_ok(format($q$ select public.reset_password(%L, 'provisional1') $q$, tests.uid('A')),
    'P0001', 'No puedes restablecer la contraseña de un administrador', 'ni al principal');
end $$;

create function tests.test_121_la_provisional_vale_y_obliga_a_cambiarla() returns setof text language plpgsql as $$
begin
  perform tests.principal();
  perform tests.as_user('A');
  return next lives_ok(format($q$ select public.reset_password(%L, 'provisional1') $q$, tests.uid('B')), 'el admin la pone');
  perform tests.as_owner();
  return next ok(tests.vale('B', 'provisional1'), 'sirve para entrar');
  return next is((select must_change_password from public.profiles where id = tests.uid('B')), true, 'queda obligado a cambiarla');
  update auth.users set encrypted_password = extensions.crypt('la-suya-nueva', extensions.gen_salt('bf', 10))
    where id = tests.uid('B');
  return next is((select must_change_password from public.profiles where id = tests.uid('B')), false, 'al cambiarla se quita');
end $$;
