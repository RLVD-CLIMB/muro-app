-- Los datos internos de un perfil solo los lee su dueño; el nivel, además, su entrenador.
create function tests.test_380_perfil_ajeno() returns setof text language plpgsql as $$
begin
  perform tests.as_user('C');
  update public.profiles set climb_level = 'intermedio' where id = tests.uid('C');
  return next is((select climb_level from public.my_profile()), 'intermedio', 'cada uno lee su perfil entero');
  return next is((select count(*)::int from public.my_profile()), 1, 'y solo el suyo');
  perform tests.as_user('B');
  return next is((select count(*)::int from public.profiles where id = tests.uid('C') and display_name is not null), 1, 'de los demás, quién son');
  return next throws_ok('select must_change_password from public.profiles', '42501', null, 'no si llevan contraseña provisional');
  return next throws_ok('select training_consent_at from public.profiles', '42501', null, 'ni su permiso de datos');
  return next throws_ok('select climb_level from public.profiles', '42501', null, 'ni su nivel');
  return next is((select count(*)::int from public.client_levels() where id = tests.uid('C')), 0, 'el nivel tampoco por la función');
  perform tests.as_anon();
  return next throws_ok('select * from public.my_profile()', '42501', null, 'un visitante no la llama');
end $$;
