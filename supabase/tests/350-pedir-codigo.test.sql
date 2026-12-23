-- Interruptor «Pedir código para registrarse»: encendido de serie y solo lo cambia el administrador principal.
create function tests.test_350_pedir_codigo() returns setof text language plpgsql as $$
begin
  perform tests.as_owner();
  update public.profiles set is_owner = false where is_owner;
  update public.profiles set is_owner = true where id = tests.uid('A');
  update public.profiles set is_admin = true where id = tests.uid('C');
  return next is((select column_default from information_schema.columns where table_schema = 'public' and table_name = 'group_settings' and column_name = 'require_code'), 'true', 'de serie, encendido');
  update public.group_settings set require_code = true;

  perform tests.as_anon();
  return next ok(public.code_required(), 'quien llega sabe que hace falta código');
  return next throws_ok($q$ select public.set_code_required(false) $q$, '42501', null, 'un visitante no lo apaga');

  perform tests.as_user('O');
  return next throws_ok($q$ select public.open_account('Olga') $q$, '42501', 'Hace falta el código de invitación', 'sin código no hay cuenta, tampoco con Google');
  return next throws_ok($q$ select public.set_code_required(false) $q$, '42501', null, 'sin perfil no se apaga');
  perform tests.as_user('C');
  return next throws_ok($q$ select public.set_code_required(false) $q$, '42501', null, 'otro administrador tampoco');
  return next throws_ok($q$ update public.group_settings set require_code = false $q$, '42501', null, 'ni escribiendo en la tabla');

  perform tests.as_user('A');
  return next lives_ok($q$ select public.set_code_required(false) $q$, 'el principal lo apaga');
  perform tests.as_user('O');
  return next is((public.open_account('Olga')).display_name, 'Olga', 'apagado, se entra sin código');

  perform tests.as_user('A');
  return next lives_ok($q$ select public.set_code_required(null) $q$, 'un valor vacío');
  return next ok(public.code_required(), 'lo deja encendido');
end $$;
