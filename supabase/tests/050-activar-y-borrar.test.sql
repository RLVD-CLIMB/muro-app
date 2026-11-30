-- Activar o desactivar paredes y borrar muros y bloques (solo admin).
-- Datos de partida en fixture.sql. Ejecutar con `npm run test:db`.

-- Añade a los datos de partida:
--   V1 (activa): un segundo panel, un borrador de C (D1) y dos ascensiones a PR1
--   V3: otra pared publicada y apagada, con un panel y una presa
create function tests.historia() returns void language plpgsql as $$
declare
  shape jsonb := '{"type":"ellipse","cx":100,"cy":100,"rx":10,"ry":10,"rot":0}';
begin
  perform tests.as_owner();
  insert into public.panels (id, version_id, position, name, angle_deg, image_path, width_px, height_px,
                             grid_cols, grid_rows, px_per_step, outline)
  values ('20000000-0000-0000-0000-000000000009', tests.id('V1'), 2, 'Lateral', 0, 'v1/p2.jpg',
          1000, 1200, 10, 12, 100, '[]');
  insert into public.problems (id, version_id, setter_id, name, setter_grade, is_draft)
    values (tests.d1(), tests.id('V1'), tests.uid('C'), 'A medias', 9, true);
  insert into public.problem_holds (problem_id, hold_id, role) values (tests.d1(), tests.id('H1'), 'start');
  insert into public.ascents (problem_id, user_id, stars, grade) values
    (tests.id('PR1'), tests.uid('B'), 3, 10),
    (tests.id('PR1'), tests.uid('C'), 4, 12);

  -- Se rellena como borrador y después se marca publicada (una archivada es de solo lectura)
  insert into public.wall_versions (id, name) values (tests.v3(), 'Muro antiguo');
  insert into public.panels (id, version_id, position, name, angle_deg, image_path, width_px, height_px,
                             grid_cols, grid_rows, px_per_step, outline)
  values ('20000000-0000-0000-0000-000000000003', tests.v3(), 1, 'Frontal', 30, 'v3/p3.jpg',
          1000, 1200, 10, 12, 100, '[]');
  insert into public.holds (id, panel_id, shape)
    values ('30000000-0000-0000-0000-000000000009', '20000000-0000-0000-0000-000000000003', shape);
  perform set_config('muro.publishing', 'on', true);
  update public.wall_versions set published_at = now() where id = tests.v3();
  perform set_config('muro.publishing', '', true);
end $$;

create function tests.d1() returns uuid language sql immutable as
  $$ select '40000000-0000-0000-0000-0000000000d1'::uuid $$;
create function tests.v3() returns uuid language sql immutable as
  $$ select '10000000-0000-0000-0000-000000000003'::uuid $$;

create function tests.apagar_v1() returns void language plpgsql as $$
begin
  perform tests.as_owner();
  perform set_config('muro.publishing', 'on', true);
  update public.wall_versions set is_active = false where id = tests.id('V1');
  perform set_config('muro.publishing', '', true);
end $$;

-- Filas que quedan de todo lo que colgaba de V1 (se llama como dueño, sin RLS)
create function tests.restos_v1() returns text language sql as $$
  select concat_ws(' ',
    'versiones=' || (select count(*) from public.wall_versions where id = tests.id('V1')),
    'paneles=' || (select count(*) from public.panels
                   where id in (tests.id('P1'), '20000000-0000-0000-0000-000000000009')),
    'presas=' || (select count(*) from public.holds where id in (tests.id('H1'), tests.id('H2'))),
    'bloques=' || (select count(*) from public.problems where id in (tests.id('PR1'), tests.d1())),
    'presas_de_bloque=' || (select count(*) from public.problem_holds
                            where problem_id in (tests.id('PR1'), tests.d1())),
    'ascensiones=' || (select count(*) from public.ascents where problem_id in (tests.id('PR1'), tests.d1())))
$$;

-- ───────────────────────── Solo el admin

create function tests.test_60_solo_el_admin() returns setof text language plpgsql as $$
declare
  who text;
begin
  perform tests.historia();
  foreach who in array array['B', 'O'] loop
    perform tests.as_user(who);
    return next throws_ok(format($q$ select public.set_version_active(%L, true) $q$, tests.v3()),
      '42501', 'Solo el admin puede activar o desactivar una pared', who || ' no activa paredes');
    return next throws_ok(format($q$ select public.wall_deletion_summary(%L) $q$, tests.id('V1')),
      '42501', 'Solo el admin puede borrar una pared', who || ' no ve el recuento');
    return next throws_ok(format($q$ select public.delete_wall(%L) $q$, tests.id('V1')),
      '42501', 'Solo el admin puede borrar una pared', who || ' no borra paredes');
    return next throws_ok(format($q$ select public.delete_problem(%L) $q$, tests.id('PR1')),
      '42501', 'Solo el admin puede borrar un bloque', who || ' no borra bloques con la función');
  end loop;
  perform tests.as_anon();
  return next throws_ok(format($q$ select public.set_version_active(%L, true) $q$, tests.v3()),
    '42501', null, 'un visitante no activa paredes');
  return next throws_ok(format($q$ select public.wall_deletion_summary(%L) $q$, tests.id('V1')),
    '42501', null, 'ni ve el recuento');
  return next throws_ok(format($q$ select public.delete_wall(%L) $q$, tests.id('V1')),
    '42501', null, 'ni borra paredes');
  return next throws_ok(format($q$ select public.delete_problem(%L) $q$, tests.id('PR1')),
    '42501', null, 'ni borra bloques');
  perform tests.as_owner();
  return next is(tests.restos_v1(),
    'versiones=1 paneles=2 presas=2 bloques=2 presas_de_bloque=3 ascensiones=2', 'no se ha perdido nada');
end $$;

create function tests.test_61_cada_autor_solo_sus_borradores() returns setof text language plpgsql as $$
begin
  perform tests.historia();
  perform tests.as_user('B');
  delete from public.problems where id = tests.id('PR1');
  delete from public.problems where id = tests.d1();
  perform tests.as_owner();
  return next ok(exists (select 1 from public.problems where id = tests.id('PR1')),
    'el autor no borra su bloque publicado');
  return next ok(exists (select 1 from public.problems where id = tests.d1()),
    'ni el borrador de otro');

  perform tests.as_user('A');
  delete from public.problems where id = tests.id('PR1');
  perform tests.as_owner();
  return next ok(exists (select 1 from public.problems where id = tests.id('PR1')),
    'el admin tampoco borra a mano: usa su función');

  perform tests.as_user('C');
  delete from public.problems where id = tests.d1();
  perform tests.as_owner();
  return next ok(not exists (select 1 from public.problems where id = tests.d1()), 'el autor borra su borrador');
  return next is((select count(*)::int from public.problem_holds where problem_id = tests.d1()), 0, 'y sus presas');
end $$;

create function tests.test_62_la_marca_no_basta_sin_ser_admin() returns setof text language plpgsql as $$
begin
  perform tests.historia();
  perform tests.apagar_v1();

  perform tests.as_user('C');
  perform set_config('muro.admin_delete', 'on', true);
  return next throws_ok(format($q$ delete from public.problems where id = %L $q$, tests.d1()),
    'P0001', 'La versión está archivada y es de solo lectura', 'ni su borrador en una pared apagada');
  return next throws_ok(format($q$ delete from public.ascents where problem_id = %L and user_id = auth.uid() $q$,
    tests.id('PR1')), 'P0001', 'La versión está archivada y es de solo lectura', 'ni su ascensión');

  perform tests.as_user('B');
  return next throws_ok(format($q$ delete from public.problem_holds where problem_id = %L $q$, tests.id('PR1')),
    'P0001', 'La versión está archivada y es de solo lectura', 'ni las presas de su bloque');
  delete from public.problems where id = tests.id('PR1');
  delete from public.wall_versions where id = tests.id('V1');
  perform tests.as_owner();
  return next is(tests.restos_v1(),
    'versiones=1 paneles=2 presas=2 bloques=2 presas_de_bloque=3 ascensiones=2', 'no se ha perdido nada');

  -- Aunque se saltara RLS, el propio trigger exige ser admin
  perform tests.as_user('B');
  reset role;
  return next throws_ok(format($q$ delete from public.wall_versions where id = %L $q$, tests.v3()),
    'P0001', 'Una versión publicada no se puede borrar', 'la marca sin admin no borra una versión publicada');
  return next throws_ok(format($q$ delete from public.problems where id = %L $q$, tests.d1()),
    'P0001', 'La versión está archivada y es de solo lectura', 'ni un bloque archivado');
end $$;

-- ───────────────────────── Activar y desactivar

create function tests.test_63_activar_y_desactivar() returns setof text language plpgsql as $$
begin
  perform tests.historia();
  perform tests.as_user('A');
  perform public.set_version_active(tests.v3(), true);
  return next is((select array_agg(id) from public.wall_versions where is_active), array[tests.v3()],
    'activar una apagada deja exactamente esa activa');
  return next lives_ok(format($q$ select public.set_version_active(%L, true) $q$, tests.v3()),
    'activar la que ya lo está no falla');
  return next is((select array_agg(id) from public.wall_versions where is_active), array[tests.v3()],
    'y sigue siendo la única');

  perform public.set_version_active(tests.v3(), false);
  return next is((select count(*)::int from public.wall_versions where is_active), 0,
    'al desactivarla no queda ninguna');
  return next ok((select published_at is not null from public.wall_versions where id = tests.v3()),
    'sigue publicada');

  return next throws_ok(format($q$ select public.set_version_active(%L, true) $q$, tests.id('V2')),
    'P0001', 'Solo se puede activar o desactivar una pared publicada', 'un borrador no se activa');
  return next throws_ok(format($q$ select public.set_version_active(%L, false) $q$, tests.id('V2')),
    'P0001', 'Solo se puede activar o desactivar una pared publicada', 'ni se desactiva');
  return next throws_ok($q$ select public.set_version_active(gen_random_uuid(), true) $q$,
    'P0001', 'Solo se puede activar o desactivar una pared publicada', 'ni una que no existe');
  return next throws_ok(format($q$ update public.wall_versions set is_active = true where id = %L $q$, tests.v3()),
    'P0001', 'Activar una versión solo se hace publicándola', 'la marca de publicación queda apagada');

  perform public.set_version_active(tests.id('V1'), true);
  perform tests.as_user('C');
  return next lives_ok(format($q$ insert into public.ascents (problem_id, user_id, stars, grade)
    values (%L, auth.uid(), 5, 10) $q$, tests.id('PR1')), 'al reactivarla se vuelve a escalar en ella');
end $$;

-- ───────────────────────── Borrar

create function tests.test_64_recuento() returns setof text language plpgsql as $$
begin
  perform tests.historia();
  perform tests.as_user('A');
  return next is((select count(*)::int from public.problems where id = tests.d1()), 0,
    'el admin no ve el borrador ajeno');
  return next is(public.wall_deletion_summary(tests.id('V1'))::jsonb,
    '{"problems": 2, "drafts": 1, "ascents": 2}'::jsonb, 'pero el recuento lo incluye');
  return next is(public.wall_deletion_summary(tests.v3())::jsonb,
    '{"problems": 0, "drafts": 0, "ascents": 0}'::jsonb, 'una pared sin bloques da ceros');
  return next throws_ok($q$ select public.wall_deletion_summary(gen_random_uuid()) $q$,
    'P0001', 'La pared no existe', 'una pared que no existe da error');
end $$;

create function tests.test_65_borrar_pared_activa() returns setof text language plpgsql as $$
begin
  perform tests.historia();
  perform tests.as_user('A');
  return next is(public.delete_wall(tests.id('V1')), array['v1/p1.jpg', 'v1/p2.jpg'],
    'devuelve las rutas de las fotos');
  return next is(current_setting('muro.admin_delete', true), '', 'la marca queda apagada');
  perform tests.as_owner();
  return next is(tests.restos_v1(),
    'versiones=0 paneles=0 presas=0 bloques=0 presas_de_bloque=0 ascensiones=0', 'no queda ninguna fila');
  return next ok(exists (select 1 from public.wall_versions where id = tests.v3()), 'las demás paredes siguen');
end $$;

create function tests.test_66_borrar_pared_archivada() returns setof text language plpgsql as $$
begin
  perform tests.historia();
  perform tests.apagar_v1();
  perform tests.as_user('A');
  return next is(public.delete_wall(tests.id('V1')), array['v1/p1.jpg', 'v1/p2.jpg'],
    'devuelve las rutas de las fotos');
  perform tests.as_owner();
  return next is(tests.restos_v1(),
    'versiones=0 paneles=0 presas=0 bloques=0 presas_de_bloque=0 ascensiones=0', 'no queda ninguna fila');
  perform tests.as_user('A');
  return next throws_ok(format($q$ select public.delete_wall(%L) $q$, tests.id('V1')),
    'P0001', 'La pared no existe', 'no se borra dos veces');
end $$;

create function tests.test_67_las_protecciones_siguen() returns setof text language plpgsql as $$
begin
  perform tests.historia();
  perform tests.as_user('A');
  perform public.delete_wall(tests.id('V1'));
  return next throws_ok(format($q$ delete from public.wall_versions where id = %L $q$, tests.v3()),
    'P0001', 'Una versión publicada no se puede borrar',
    'tras delete_wall, el borrado directo de otra publicada sigue fallando');
end $$;

create function tests.test_68_borrar_bloque() returns setof text language plpgsql as $$
begin
  perform tests.historia();
  perform tests.apagar_v1();
  perform tests.as_user('A');
  perform public.delete_problem(tests.id('PR1'));
  return next is(current_setting('muro.admin_delete', true), '', 'la marca queda apagada');
  perform tests.as_owner();
  return next ok(not exists (select 1 from public.problems where id = tests.id('PR1')),
    'borra un bloque de una pared archivada');
  return next is((select count(*)::int from public.problem_holds where problem_id = tests.id('PR1')), 0, 'sus presas');
  return next is((select count(*)::int from public.ascents where problem_id = tests.id('PR1')), 0, 'y sus ascensiones');
  return next ok(exists (select 1 from public.problems where id = tests.d1()), 'los demás bloques siguen');
  perform tests.as_user('A');
  return next lives_ok(format($q$ select public.delete_problem(%L) $q$, tests.d1()),
    'también borra un borrador ajeno');
  return next throws_ok(format($q$ select public.delete_problem(%L) $q$, tests.id('PR1')),
    'P0001', 'El bloque no existe', 'un bloque que no existe da error');
end $$;

create function tests.test_69_con_ascensiones_no_se_retira() returns setof text language plpgsql as $$
begin
  perform tests.historia(); -- PR1, de B, tiene una ascensión de C
  perform tests.as_user('B');
  return next throws_ok(format($q$ update public.problems set is_draft = true where id = %L $q$, tests.id('PR1')),
    'P0001', 'Este bloque ya tiene ascensiones', 'el autor no lo vuelve borrador a mano');
  return next throws_ok(format($q$ select public.save_problem(%L, 'Primero', 10::smallint, '', 'marked',
    '[]'::jsonb, true) $q$, tests.id('PR1')),
    'P0001', 'Este bloque ya tiene ascensiones', 'ni guardándolo como borrador');
  return next lives_ok(format($q$ update public.problems set name = 'Retocado' where id = %L $q$, tests.id('PR1')),
    'sí puede seguir editándolo');
  delete from public.problems where id = tests.id('PR1');
  -- Aunque se saltara RLS, el propio trigger no deja borrarlo
  reset role;
  return next throws_ok(format($q$ delete from public.problems where id = %L $q$, tests.id('PR1')),
    'P0001', 'Este bloque ya tiene ascensiones', 'ni borrarlo');
  perform tests.as_owner();
  return next is((select count(*)::int from public.ascents where problem_id = tests.id('PR1')), 2,
    'las ascensiones siguen');
  return next is((select is_draft from public.problems where id = tests.id('PR1')), false, 'y sigue publicado');

  perform tests.as_user('A');
  return next lives_ok(format($q$ select public.delete_problem(%L) $q$, tests.id('PR1')),
    'el admin lo borra con su función');
  perform tests.as_owner();
  return next is((select count(*)::int from public.ascents where problem_id = tests.id('PR1')), 0,
    'con sus ascensiones');
end $$;

-- Sin una política de lectura, Storage remove() no borra nada y no da error
create function tests.test_70_el_admin_lee_las_fotos() returns setof text language plpgsql as $$
begin
  return next is((select count(*)::int from pg_policies
                  where schemaname = 'storage' and tablename = 'objects' and cmd = 'SELECT'
                    and roles = '{authenticated}' and qual like '%wall-photos%' and qual like '%is_admin%'),
    1, 'hay una política de lectura de fotos, solo para el admin');
  insert into storage.objects (bucket_id, name) values ('wall-photos', 'prueba/lectura.jpg');
  perform tests.as_user('A');
  return next is((select count(*)::int from storage.objects where name = 'prueba/lectura.jpg'), 1, 'el admin ve la foto');
  perform tests.as_user('B');
  return next is((select count(*)::int from storage.objects where name = 'prueba/lectura.jpg'), 0, 'un miembro no');
end $$;
