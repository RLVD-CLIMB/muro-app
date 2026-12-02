-- Sin email confirmado no se puede unir al grupo, aunque el código sea bueno.
create function tests.test_170_unirse_exige_email_confirmado() returns setof text language plpgsql as $$
begin
  perform tests.as_owner();
  update auth.users set email_confirmed_at = null where id = tests.uid('E');
  perform tests.as_user('E');
  return next throws_ok($q$ select public.join_group('123456', 'Eva') $q$, '42501', null, 'con el email sin confirmar no se une');
  perform tests.as_owner();
  update auth.users set email_confirmed_at = now() where id = tests.uid('E');
  perform tests.as_user('E');
  return next ok((public.join_group('123456', 'Eva')).id is not null, 'confirmado, sí');
end $$;
