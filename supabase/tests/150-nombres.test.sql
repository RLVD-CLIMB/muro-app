-- Nombre, apellido y apodo: se enseña el apodo y, si no hay, el nombre; uno de los dos siempre. Datos en fixture.sql.

create function tests.test_150_nombres() returns setof text language plpgsql as $$
begin
  perform tests.as_user('B');
  update public.profiles set first_name = 'Beatriz', last_name = 'Gil', nickname = 'Bea' where id = tests.uid('B');
  perform tests.as_owner();
  return next is((select display_name from public.profiles where id = tests.uid('B')), 'Bea', 'se enseña el apodo');
  perform tests.as_user('B');
  update public.profiles set nickname = '  ' where id = tests.uid('B');
  perform tests.as_owner();
  return next is((select display_name from public.profiles where id = tests.uid('B')), 'Beatriz', 'sin apodo, el nombre');
  perform tests.as_user('B');
  return next throws_ok(format($q$ update public.profiles set first_name = '', nickname = '' where id = %L $q$, tests.uid('B')),
    '23514', null, 'no se pueden dejar los dos vacíos');
  perform tests.as_owner();
  return next ok((select first_name from public.profiles where id = tests.uid('C')) is not null, 'quien entra solo con display_name recibe su nombre');
  perform tests.as_user('C');
  update public.profiles set first_name = 'Hackeado', nickname = 'Hackeado' where id = tests.uid('B');
  perform tests.as_owner();
  return next is((select display_name from public.profiles where id = tests.uid('B')), 'Beatriz', 'C no cambia los nombres de B');
  perform tests.as_anon();
  return next throws_ok('select first_name from public.profiles', '42501', null, 'un visitante no lee nombre ni apellido');
  return next throws_ok($q$ update public.profiles set nickname = 'x' $q$, '42501', null, 'un visitante no escribe');
end $$;
