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
  return next throws_ok(format($q$ select public.reset_password(%L, 'Provisional1!') $q$, tests.uid('B')),
    '42501', 'Solo el administrador principal puede restablecer contraseñas', 'un miembro no');
  return next throws_ok(format($q$ update public.profiles set must_change_password = false where id = %L $q$, tests.uid('C')),
    '42501', null, 'ni se quita la marca a mano');
  perform tests.as_anon();
  return next throws_ok(format($q$ select public.reset_password(%L, 'Provisional1!') $q$, tests.uid('B')), '42501', null, 'ni un visitante');
  -- Un admin que no es el principal no puede: con la contraseña entraría en la cuenta de otro
  perform tests.as_owner();
  update public.profiles set is_admin = true where id = tests.uid('C');
  perform tests.as_user('C');
  return next throws_ok(format($q$ select public.reset_password(%L, 'Provisional1!') $q$, tests.uid('B')),
    '42501', 'Solo el administrador principal puede restablecer contraseñas', 'ni un admin que no es el principal');
  perform tests.as_user('A');
  return next throws_ok(format($q$ select public.reset_password(%L, 'Provisional1!') $q$, tests.uid('A')),
    'P0001', 'La tuya se cambia desde tu perfil', 'ni la propia');
  return next throws_ok(format($q$ select public.reset_password(%L, 'Corta1!') $q$, tests.uid('B')),
    'P0001', 'La contraseña necesita 8 caracteres o más, con mayúscula, minúscula, número y símbolo', 'ni una corta');
  return next throws_ok(format($q$ select public.reset_password(%L, 'provisional1') $q$, tests.uid('B')),
    'P0001', 'La contraseña necesita 8 caracteres o más, con mayúscula, minúscula, número y símbolo', 'ni una sin mayúscula ni símbolo');
  return next lives_ok(format($q$ select public.reset_password(%L, 'Provisional-1') $q$, tests.uid('B')), 'el guion cuenta como símbolo');
  return next lives_ok(format($q$ select public.reset_password(%L, 'Provisional]1') $q$, tests.uid('B')), 'y el corchete');
end $$;

create function tests.test_121_la_provisional_vale_y_obliga_a_cambiarla() returns setof text language plpgsql as $$
begin
  perform tests.principal();
  perform tests.as_user('A');
  return next lives_ok(format($q$ select public.reset_password(%L, 'Provisional1!') $q$, tests.uid('B')), 'el principal la pone');
  perform tests.as_owner();
  return next ok(tests.vale('B', 'Provisional1!'), 'sirve para entrar');
  return next is((select must_change_password from public.profiles where id = tests.uid('B')), true, 'queda obligado a cambiarla');
  update auth.users set encrypted_password = extensions.crypt('la-suya-nueva', extensions.gen_salt('bf', 10))
    where id = tests.uid('B');
  return next is((select must_change_password from public.profiles where id = tests.uid('B')), false, 'al cambiarla se quita');
end $$;
