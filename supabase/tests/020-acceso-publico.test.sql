-- Ver sin registrarse, estadísticas públicas y código de invitación de un solo uso.
-- Los datos de partida están en fixture.sql. Ejecutar con `npm run test:db`.

-- ───────────────────────── Visitante sin sesión

create function tests.test_20_visitante_ve_lo_publicado() returns setof text language plpgsql as $$
begin
  perform tests.as_anon();
  -- Los bloques solo los ve por guest_site_wall (320-muestra-por-sitio)
  return next is((select count(*)::int from public.problems where id = tests.id('PR1')), 0, 'no lee bloques de la tabla');
  return next is((select count(*)::int from public.wall_versions where id in (tests.id('V1'), tests.id('V2'))), 1, 've solo la versión publicada');
  return next is((select count(*)::int from public.panels where id in (tests.id('P1'), tests.id('P2'))), 1, 'no ve paneles de borradores');
  return next is((select count(*)::int from public.holds where id in (tests.id('H1'), tests.id('H2'), tests.id('H3'))), 2, 'no ve presas de borradores');
  return next is((select count(*)::int from public.problem_holds where problem_id = tests.id('PR1')), 0, 'ni sus presas');
end $$;

create function tests.test_21_visitante_ve_el_autor() returns setof text language plpgsql as $$
begin
  perform tests.as_anon();
  return next is((select display_name from public.profiles where id = tests.uid('B')), null,
    'no ve perfiles: el autor se lo da guest_site_wall');
  return next is((select count(*)::int from public.profiles where id in (tests.uid('A'), tests.uid('B'), tests.uid('C'))), 0, 'ninguno');
  return next throws_ok($q$ select is_admin from public.profiles $q$, '42501', null,
    'no ve quién es admin');
end $$;

create function tests.test_22_visitante_no_ve_quien_repite() returns setof text language plpgsql as $$
begin
  perform tests.as_owner();
  insert into public.ascents (problem_id, user_id, stars, grade) values (tests.id('PR1'), tests.uid('C'), 4, 10);
  perform tests.as_anon();
  return next throws_ok($q$ select count(*) from public.ascents $q$, '42501', null,
    'no puede leer las ascensiones');
  perform tests.as_owner();
  return next is((select repeats from public.problems where id = tests.id('PR1')), 1,
    'el bloque lleva la cuenta');
  perform tests.as_anon();
  return next throws_ok($q$ select count(*) from public.group_settings $q$, '42501', null,
    'ni el código de invitación');
end $$;

create function tests.test_23_visitante_no_escribe() returns setof text language plpgsql as $$
begin
  perform tests.as_anon();
  return next throws_ok(format($q$ insert into public.problems (version_id, setter_id, name, setter_grade)
    values (%L, %L, 'Anónimo', 9) $q$, tests.id('V1'), tests.uid('B')), '42501', null, 'no crea bloques');
  return next throws_ok(format($q$ insert into public.ascents (problem_id, user_id, stars, grade)
    values (%L, %L, 5, 10) $q$, tests.id('PR1'), tests.uid('B')), '42501', null, 'no apunta ascensiones');
  return next throws_ok(format($q$ update public.problems set name = 'X' where id = %L $q$, tests.id('PR1')),
    '42501', null, 'no edita bloques');
  return next throws_ok($q$ select public.join_group('123456', 'Anónimo') $q$, '42501', null,
    'no se une sin cuenta');
end $$;

create function tests.test_24_admin_ve_borradores() returns setof text language plpgsql as $$
begin
  perform tests.as_user('A');
  return next is((select count(*)::int from public.wall_versions where id in (tests.id('V1'), tests.id('V2'))), 2, 'el admin ve también los borradores');
  return next is((select count(*)::int from public.holds where id in (tests.id('H1'), tests.id('H2'), tests.id('H3'))), 3, 'y sus presas');
  perform tests.as_user('C');
  return next is((select count(*)::int from public.wall_versions where id in (tests.id('V1'), tests.id('V2'))), 1, 'un miembro no ve borradores');
end $$;

-- ───────────────────────── Estadísticas

create function tests.test_25_estadisticas_en_el_bloque() returns setof text language plpgsql as $$
begin
  perform tests.as_owner();
  insert into public.ascents (problem_id, user_id, stars, grade) values
    (tests.id('PR1'), tests.uid('B'), 3, 10),
    (tests.id('PR1'), tests.uid('C'), 4, 12),
    (tests.id('PR1'), tests.uid('A'), 5, 11);
  perform tests.as_owner();
  return next is((select repeats from public.problems where id = tests.id('PR1')), 3, 'repeticiones');
  return next is((select avg_stars from public.problems where id = tests.id('PR1')), 4.00::numeric, 'estrellas');
  return next is((select consensus_grade from public.problems where id = tests.id('PR1')), 11::smallint, 'grado');

  perform tests.as_user('C');
  delete from public.ascents where user_id = auth.uid();
  perform tests.as_owner();
  return next is((select repeats from public.problems where id = tests.id('PR1')), 2, 'al borrar baja');
  return next is((select avg_stars from public.problems where id = tests.id('PR1')), 4.00::numeric,
    'la media se recalcula');
  return next is((select consensus_grade from public.problems where id = tests.id('PR1')), 10::smallint,
    'con dos grados, la mediana inferior');
end $$;

create function tests.test_26_miembro_ve_quien_repite() returns setof text language plpgsql as $$
begin
  perform tests.as_owner();
  insert into public.ascents (problem_id, user_id, stars, grade) values (tests.id('PR1'), tests.uid('C'), 4, 10);
  perform tests.as_user('B');
  return next is((select p.display_name from public.ascents a join public.profiles p on p.id = a.user_id
    where a.problem_id = tests.id('PR1')), 'Carlos', 'un miembro ve quién lo ha repetido');
end $$;

create function tests.test_27_nadie_falsea_estadisticas() returns setof text language plpgsql as $$
begin
  perform tests.as_user('B');
  return next throws_ok(format($q$ update public.problems set repeats = 99 where id = %L $q$, tests.id('PR1')),
    '42501', null, 'el autor no puede cambiar las repeticiones');
  return next throws_ok(format($q$ insert into public.problems (version_id, setter_id, name, setter_grade, repeats)
    values (%L, auth.uid(), 'Trampa', 9, 50) $q$, tests.id('V1')), '42501', null,
    'ni crear un bloque con repeticiones');
  return next lives_ok(format($q$ update public.problems set name = 'Renombrado' where id = %L $q$, tests.id('PR1')),
    'sí puede cambiar el nombre');
end $$;

-- ───────────────────────── Código de invitación

create function tests.test_28_codigo_de_seis_cifras() returns setof text language plpgsql as $$
begin
  perform tests.as_owner();
  return next matches(private.new_invite_code(), '^[0-9]{6}$', 'el generador da 6 cifras');
  perform tests.as_user('A');
  return next matches(public.rotate_invite_code(), '^[0-9]{6}$', 'el admin genera códigos de 6 cifras');
end $$;

create function tests.test_29_codigo_de_un_solo_uso() returns setof text language plpgsql as $$
declare
  nuevo text;
begin
  perform tests.as_user('O');
  return next ok((public.join_group('123456', 'Olga')).id is not null, 'el código vale para la primera persona');
  perform tests.as_owner();
  nuevo := (select invite_code from public.group_settings);
  return next isnt(nuevo, '123456', 'al usarse, se genera otro');
  return next matches(nuevo, '^[0-9]{6}$', 'también de 6 cifras');
  perform tests.as_user('E');
  return next ok((public.join_group('123456', 'Eva')).id is null, 'el código usado ya no vale para otra persona');
  return next ok((public.join_group(nuevo, 'Eva')).id is not null, 'el nuevo sí');
end $$;

create function tests.test_30_sin_comprobar_codigo_sin_cuenta() returns setof text language plpgsql as $$
begin
  return next hasnt_function('public', 'check_invite_code', 'el código ya no se puede probar sin cuenta');
  perform tests.as_user('O');
  return next ok((public.join_group('000000', 'Olga')).id is null, 'un código malo no une');
  perform tests.as_owner();
  return next is((select failed_attempts from public.group_settings), 1, 'el fallo cuenta en el total');
  return next is((select failures from private.invite_failures where user_id = tests.uid('O')), 1, 'y en los de esa persona');
end $$;

create function tests.test_31_limite_de_intentos() returns setof text language plpgsql as $$
declare i int;
begin
  -- 5 fallos de una persona la bloquean a ella, no a las demás
  perform tests.as_user('O');
  for i in 1..5 loop perform public.join_group('000000', 'Olga'); end loop;
  return next throws_ok($q$ select public.join_group('123456', 'Olga') $q$, 'P0001',
    'Demasiados intentos, prueba más tarde', 'con 5 fallos en la hora, esa persona se bloquea');
  perform tests.as_user('E');
  return next ok((public.join_group('123456', 'Eva')).id is not null, 'otra persona sí puede unirse');
  -- El límite común sigue de red de seguridad
  perform tests.as_owner();
  update public.group_settings set failed_attempts = 100, attempts_window_start = now();
  delete from private.invite_failures;
  perform tests.as_user('O');
  return next throws_ok($q$ select public.join_group('123456', 'Olga') $q$, 'P0001',
    'Demasiados intentos, prueba más tarde', 'con 100 fallos en la hora entre todos, se bloquea');
  perform tests.as_owner();
  update public.group_settings set attempts_window_start = now() - interval '61 minutes';
  update public.group_settings set invite_code = '123456';
  perform tests.as_user('O');
  return next ok((public.join_group('123456', 'Olga')).id is not null, 'pasada la hora, vuelve a funcionar');
end $$;
