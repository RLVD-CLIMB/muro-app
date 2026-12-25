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

-- Ningún enlace sustituye al código mientras esté encendido (decisión del 2026-12-25)
create function tests.test_350_con_un_enlace_tambien() returns setof text language plpgsql as $$
declare
  s constant uuid := '80000000-0000-0000-0000-000000000009';
  app text; site text; code text;
begin
  perform tests.as_owner();
  update public.profiles set is_owner = false where is_owner;
  update public.profiles set is_owner = true where id = tests.uid('A');
  update public.group_settings set require_code = true, invite_code = '123456';
  insert into public.sites (id, name, kind, status, is_private) values (s, 'Roco', 'rocodromo', 'aprobado', true);
  insert into auth.users (id, email, email_confirmed_at) values (tests.uid('D'), 'd2@test.invalid', now()) on conflict (id) do update set email_confirmed_at = now();
  perform tests.as_user('A');
  app := public.create_app_invite();
  site := public.create_site_invite(s, true);

  perform tests.as_user('O');
  return next throws_ok(format('select public.accept_app_invite(%L, %L)', app, 'Olga'), '42501', 'Hace falta el código de invitación', 'con el enlace de la app y sin código, no');
  return next throws_ok(format('select public.accept_site_invite(%L, %L)', site, 'Olga'), '42501', 'Hace falta el código de invitación', 'con el de llevar un rocódromo, tampoco');
  return next throws_ok(format('select public.accept_app_invite(%L, %L, %L)', app, 'Olga', ' '), '42501', 'Hace falta el código de invitación', 'ni con el código vacío');
  return next is((public.accept_app_invite(app, 'Olga', '000000')).id, null, 'un código que no es');
  return next is(public.accept_site_invite(site, 'Olga', '000000'), null, 'en ninguno de los dos');
  perform tests.as_owner();
  return next is((select failures from private.invite_failures where user_id = tests.uid('O')), 2, 'cada fallo cuenta');
  return next is((select count(*)::int from public.profiles where id = tests.uid('O')), 0, 'y no se crea la cuenta');

  perform tests.as_user('O');
  return next is((public.accept_app_invite(app, 'Olga', '123 456')).display_name, 'Olga', 'con el enlace y el código, entra');
  perform tests.as_owner();
  select invite_code into code from public.group_settings;
  return next isnt(code, '123456', 'el código queda gastado');
  return next is((select count(*)::int from public.wall_access where user_id = tests.uid('O')), 0, 'y no abre más paredes que las del enlace');

  perform tests.as_user('D');
  return next throws_ok($q$ select public.accept_app_invite('inventado', 'Dani', '123456') $q$, 'P0001', null, 'un enlace que no vale se dice antes de mirar el código');
  return next is(public.accept_site_invite(site, 'Dani', '123456'), null, 'el código gastado no vale para otra persona');
  return next is(public.accept_site_invite(site, 'Dani', code) -> 'active', 'true'::jsonb, 'con el nuevo ya lleva el rocódromo');

  -- Quien ya tenía cuenta pasó por el código en su día
  perform tests.as_user('A');
  site := public.create_site_invite(s, false);
  perform tests.as_user('C');
  return next lives_ok(format('select public.accept_site_invite(%L)', site), 'con cuenta no se vuelve a pedir');
end $$;

create function tests.test_350_adivinar_el_codigo_con_un_enlace() returns setof text language plpgsql as $$
declare app text;
begin
  perform tests.as_owner();
  update public.group_settings set require_code = true, invite_code = '123456';
  perform tests.as_user('B');
  app := public.create_app_invite();
  perform tests.as_user('O');
  perform public.accept_app_invite(app, 'Olga', '000000') from generate_series(1, 5);
  return next throws_ok(format('select public.accept_app_invite(%L, %L, %L)', app, 'Olga', '123456'), 'P0001', 'Demasiados intentos, prueba más tarde', 'a los cinco fallos se espera, aunque acierte');
  return next throws_ok($q$ select public.join_group('123456', 'Olga') $q$, 'P0001', 'Demasiados intentos, prueba más tarde', 'y son los mismos cinco que en la otra puerta');
end $$;
