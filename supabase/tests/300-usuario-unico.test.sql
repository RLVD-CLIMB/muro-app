-- El nombre de usuario no se repite.
create function tests.test_300_usuario_unico() returns setof text language plpgsql as $$
begin
  perform tests.as_user('A');
  return next lives_ok(format($q$ update public.profiles set nickname = 'Lagartija' where id = %L $q$, tests.uid('A')), 'A se lo pone');
  return next ok(public.nickname_free('lagartija'), 'el suyo le sigue valiendo');
  perform tests.as_user('B');
  return next ok(not public.nickname_free('  LAGARTIJA '), 'para B está cogido, con otras mayúsculas');
  return next throws_ok(format($q$ update public.profiles set nickname = ' lagartija' where id = %L $q$, tests.uid('B')), '23505', null, 'la base no deja repetirlo');
  return next ok(public.nickname_free('otro'), 'uno nuevo está libre');
end $$;
