-- Pruebas de esquema y permisos. Los datos de partida están en fixture.sql.
-- Ejecutar con `npm run test:db`.

-- ───────────────────────── Lectura

create function tests.test_01_sin_perfil_ve_lo_publico() returns setof text language plpgsql as $$
begin
  perform tests.as_user('O');
  return next is((select count(*)::int from public.problems where id = tests.id('PR1')), 1, 'sin perfil ve los bloques');
  return next is((select count(*)::int from public.wall_versions where id in (tests.id('V1'), tests.id('V2'))), 1, 'sin perfil ve solo versiones publicadas');
  return next is((select count(*)::int from public.profiles where id in (tests.uid('A'), tests.uid('B'), tests.uid('C'))), 0, 'sin perfil (cuenta sin unirse) no lee perfiles de nadie');
  return next is((select count(*)::int from public.group_settings), 0, 'sin perfil no ve el código');
end $$;

create function tests.test_02_miembro_ve_el_muro() returns setof text language plpgsql as $$
begin
  perform tests.as_user('C');
  return next is((select count(*)::int from public.problems where id = tests.id('PR1')), 1, 'un miembro ve los bloques');
  return next is((select count(*)::int from public.holds where id in (tests.id('H1'), tests.id('H2'), tests.id('H3'))), 2, 'un miembro ve las presas publicadas (no las de borradores)');
end $$;

-- ───────────────────────── Unirse al grupo

create function tests.test_03_unirse_con_codigo() returns setof text language plpgsql as $$
begin
  perform tests.as_user('O');
  return next ok(public.join_group('999999', 'Olga') is null, 'un código erróneo no crea perfil');
  return next ok(not exists (select 1 from public.profiles where id = tests.uid('O')), 'y no hay perfil');
  return next ok((public.join_group(' 123 456 ', 'Olga')).id is not null,
    'el código ignora espacios y otros caracteres');
  return next is((select is_admin from public.profiles where id = tests.uid('O')), false,
    'quien se une a un grupo con gente no es admin');
  return next is((select display_name from public.profiles where id = tests.uid('O')), 'Olga',
    'se guarda el nombre');
end $$;

create function tests.test_04_primer_perfil_es_admin() returns setof text language plpgsql as $$
declare
  nobody boolean;
begin
  perform tests.as_owner();
  -- Solo se borran los datos de prueba: muro-dev tiene bloques y perfiles reales
  delete from public.problem_holds where problem_id = tests.id('PR1');
  delete from public.problems where id = tests.id('PR1');
  delete from public.profiles where id in (tests.uid('A'), tests.uid('B'), tests.uid('C'));
  nobody := not exists (select 1 from public.profiles);
  perform tests.as_user('O');
  perform public.join_group('123456', 'Olga');
  return next is((select is_admin from public.profiles where id = tests.uid('O')), nobody,
    'es admin solo quien crea el primer perfil del grupo');
end $$;

create function tests.test_05_unirse_dos_veces() returns setof text language plpgsql as $$
begin
  perform tests.as_user('B');
  return next is((public.join_group('123456', 'Otra')).display_name, 'Bea',
    'unirse otra vez devuelve el perfil existente sin cambiarlo');
end $$;

create function tests.test_06_nadie_se_hace_admin() returns setof text language plpgsql as $$
begin
  perform tests.as_user('B');
  return next throws_ok($q$ update public.profiles set is_admin = true where id = auth.uid() $q$,
    '42501', null, 'un miembro no puede hacerse admin');
  return next lives_ok($q$ update public.profiles set display_name = 'Beatriz' where id = auth.uid() $q$,
    'un miembro puede cambiar su nombre');
  update public.profiles set display_name = 'X' where id = tests.uid('C');
  perform tests.as_owner();
  return next is((select display_name from public.profiles where id = tests.uid('C')), 'Carlos',
    'no puede cambiar el nombre de otro');
end $$;

create function tests.test_07_codigo_solo_admin() returns setof text language plpgsql as $$
declare
  nuevo text;
begin
  perform tests.as_user('B');
  return next is((select count(*)::int from public.group_settings), 0, 'un miembro no ve el código');
  return next throws_ok($q$ select public.rotate_invite_code() $q$, '42501', null,
    'un miembro no puede cambiar el código');
  perform tests.as_user('A');
  return next is((select invite_code from public.group_settings), '123456', 'el admin ve el código');
  nuevo := public.rotate_invite_code();
  return next isnt(nuevo, '123456', 'el admin puede cambiar el código');
  return next is((select invite_code from public.group_settings), nuevo, 'el código nuevo queda guardado');
end $$;

-- ───────────────────────── Pared (solo admin)

create function tests.test_08_miembro_no_toca_la_pared() returns setof text language plpgsql as $$
begin
  perform tests.as_user('B');
  return next throws_ok(format($q$ insert into public.holds (panel_id, shape) values (%L, '{}') $q$,
    tests.id('P1')), '42501', null, 'un miembro no puede crear presas');
  return next throws_ok($q$ insert into public.wall_versions (name) values ('Mía') $q$,
    '42501', null, 'un miembro no puede crear versiones');
  update public.panels set name = 'Hackeado' where id = tests.id('P1');
  delete from public.holds where id = tests.id('H1');
  perform tests.as_owner();
  return next is((select name from public.panels where id = tests.id('P1')), 'Frontal',
    'un miembro no puede cambiar paneles');
  return next ok(exists(select 1 from public.holds where id = tests.id('H1')),
    'un miembro no puede borrar presas');
end $$;

create function tests.test_09_presa_usada_no_se_borra() returns setof text language plpgsql as $$
begin
  perform tests.as_user('A');
  return next throws_ok(format($q$ delete from public.holds where id = %L $q$, tests.id('H1')),
    '23503', null, 'una presa usada en un bloque no se puede borrar');
end $$;

-- ───────────────────────── Bloques y ascensiones

create function tests.test_10_cada_uno_sus_bloques() returns setof text language plpgsql as $$
begin
  perform tests.as_user('C');
  return next lives_ok(format($q$ insert into public.problems (version_id, setter_id, name, setter_grade)
    values (%L, auth.uid(), 'De Carlos', 9) $q$, tests.id('V1')), 'un miembro crea un bloque');
  return next throws_ok(format($q$ insert into public.problems (version_id, setter_id, name, setter_grade)
    values (%L, %L, 'Suplantado', 9) $q$, tests.id('V1'), tests.uid('B')),
    '42501', null, 'no puede crear un bloque a nombre de otro');
  update public.problems set name = 'Robado' where id = tests.id('PR1');
  delete from public.problems where id = tests.id('PR1');
  perform tests.as_owner();
  return next is((select name from public.problems where id = tests.id('PR1')), 'Primero',
    'no puede cambiar ni borrar el bloque de otro');
  perform tests.as_user('A');
  return next lives_ok(format($q$ update public.problems set name = 'Corregido' where id = %L $q$,
    tests.id('PR1')), 'el admin puede corregir cualquier bloque');
end $$;

create function tests.test_11_presas_del_bloque() returns setof text language plpgsql as $$
begin
  perform tests.as_user('C');
  delete from public.problem_holds where problem_id = tests.id('PR1');
  perform tests.as_owner();
  return next is((select count(*)::int from public.problem_holds where problem_id = tests.id('PR1')), 2,
    'no puede quitar presas del bloque de otro');
  perform tests.as_user('B');
  return next throws_ok(format($q$ insert into public.problem_holds (problem_id, hold_id, role)
    values (%L, %L, 'hand') $q$, tests.id('PR1'), tests.id('H3')),
    'P0001', null, 'no puede usar una presa de otra versión');
end $$;

create function tests.test_12_ascensiones_propias() returns setof text language plpgsql as $$
begin
  perform tests.as_user('C');
  return next throws_ok(format($q$ insert into public.ascents (problem_id, user_id, stars, grade)
    values (%L, %L, 3, 10) $q$, tests.id('PR1'), tests.uid('B')),
    '42501', null, 'no puede apuntar ascensiones a otro');
  return next lives_ok(format($q$ insert into public.ascents (problem_id, user_id, stars, grade)
    values (%L, auth.uid(), 4, 10) $q$, tests.id('PR1')), 'apunta su propia ascensión');
  return next throws_ok(format($q$ insert into public.ascents (problem_id, user_id, stars, grade)
    values (%L, auth.uid(), 6, 10) $q$, tests.id('PR1')),
    '23514', null, 'las estrellas van de 1 a 5');
end $$;

create function tests.test_13_estadisticas() returns setof text language plpgsql as $$
begin
  perform tests.as_owner();
  insert into public.ascents (problem_id, user_id, stars, grade) values
    (tests.id('PR1'), tests.uid('B'), 3, 10),
    (tests.id('PR1'), tests.uid('C'), 4, 12),
    (tests.id('PR1'), tests.uid('A'), 5, 11);
  insert into public.problems (id, version_id, setter_id, name, setter_grade)
    values ('40000000-0000-0000-0000-000000000002', tests.id('V1'), tests.uid('C'), 'Virgen', 8);
  perform tests.as_user('C');
  return next is((select repeats from public.problems where id = tests.id('PR1')), 3, 'repeticiones');
  return next is((select avg_stars from public.problems where id = tests.id('PR1')), 4.00, 'media de estrellas');
  return next is((select consensus_grade from public.problems where id = tests.id('PR1')), 11::smallint,
    'grado de consenso = mediana');
  return next is((select repeats from public.problems where id = '40000000-0000-0000-0000-000000000002'), 0,
    'un bloque sin ascensiones tiene 0 repeticiones');
  return next ok((select consensus_grade is null from public.problems
    where id = '40000000-0000-0000-0000-000000000002'), 'y sin grado de consenso');
end $$;

-- ───────────────────────── Versiones

create function tests.test_14_publicar_version() returns setof text language plpgsql as $$
begin
  perform tests.as_user('B');
  return next throws_ok(format($q$ select public.publish_version(%L) $q$, tests.id('V2')),
    '42501', null, 'un miembro no puede publicar');
  perform tests.as_user('A');
  perform public.publish_version(tests.id('V2'));
  return next is((select count(*)::int from public.wall_versions where is_active), 1, 'queda una sola versión activa');
  return next ok((select is_active and published_at is not null from public.wall_versions where id = tests.id('V2')),
    'la nueva versión es la activa');
  perform tests.as_user('C');
  return next is((select count(*)::int from public.problems where version_id = tests.id('V1')), 1,
    'los bloques de la versión anterior siguen visibles');
  return next throws_ok(format($q$ insert into public.problems (version_id, setter_id, name, setter_grade)
    values (%L, auth.uid(), 'Tarde', 9) $q$, tests.id('V1')), 'P0001', null,
    'no se crean bloques en una versión archivada');
  return next throws_ok(format($q$ insert into public.ascents (problem_id, user_id, stars, grade)
    values (%L, auth.uid(), 4, 10) $q$, tests.id('PR1')), 'P0001', null,
    'no se apuntan ascensiones en una versión archivada');
  perform tests.as_user('A');
  return next throws_ok(format($q$ update public.holds set kind = 'volume' where id = %L $q$, tests.id('H1')),
    'P0001', null, 'ni el admin edita presas de una versión archivada');
  return next throws_ok(format($q$ delete from public.wall_versions where id = %L $q$, tests.id('V1')),
    'P0001', null, 'una versión archivada no se puede borrar');
end $$;

create function tests.test_15_reglas_de_version() returns setof text language plpgsql as $$
declare
  v3 uuid;
begin
  perform tests.as_user('A');
  return next throws_ok(format($q$ update public.wall_versions set is_active = true where id = %L $q$, tests.id('V2')),
    'P0001', null, 'activar una versión solo se hace publicando');
  insert into public.wall_versions (name) values ('Vacía') returning id into v3;
  return next throws_ok(format($q$ select public.publish_version(%L) $q$, v3),
    'P0001', null, 'no se publica una versión sin paneles');
  return next lives_ok(format($q$ delete from public.wall_versions where id = %L $q$, v3),
    'un borrador sí se puede borrar');
  return next lives_ok(format($q$ update public.holds set kind = 'volume' where id = %L $q$, tests.id('H2')),
    'el admin puede corregir presas de la versión activa');
end $$;
