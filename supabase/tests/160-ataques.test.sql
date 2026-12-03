-- Intentos de ataque: lo que cada rol NO debe poder hacer. Cada prueba pasa si el ataque falla.
-- Datos de partida en fixture.sql (A admin, B y C miembros, O con sesión sin unirse).

create function tests.test_160_visitante_no_lee_ni_escribe() returns setof text language plpgsql as $$
declare t text;
begin
  perform tests.as_anon();
  foreach t in array array['ascents', 'folders', 'folder_problems', 'group_settings', 'badge_defs', 'grade_points'] loop
    return next throws_ok(format('select * from public.%I', t), '42501', null, format('un visitante no lee %s', t));
  end loop;
  return next throws_ok('select * from public.profiles', '42501', null, 'un visitante no lee todas las columnas de perfiles');
  return next throws_ok($q$ select first_name from public.profiles $q$, '42501', null, 'ni el nombre ni el apellido');
  return next throws_ok($q$ select is_admin from public.profiles $q$, '42501', null, 'ni quién es admin');
  foreach t in array array['problems', 'holds', 'panels', 'wall_versions', 'problem_holds'] loop
    return next throws_ok(format('insert into public.%I default values', t), null, null, format('un visitante no inserta en %s', t));
  end loop;
  return next throws_ok($q$ delete from public.problems $q$, '42501', null, 'un visitante no borra bloques');
  return next throws_ok($q$ update public.problems set name = 'x' $q$, '42501', null, 'un visitante no cambia bloques');
  return next throws_ok($q$ select public.set_admin(gen_random_uuid(), true) $q$, '42501', null, 'un visitante no hace admins');
  return next throws_ok($q$ select public.reset_password(gen_random_uuid(), 'provisional1') $q$, '42501', null, 'ni cambia contraseñas');
  return next throws_ok($q$ select public.delete_user(gen_random_uuid(), null) $q$, '42501', null, 'ni borra usuarios');
  return next throws_ok($q$ select public.rotate_invite_code() $q$, '42501', null, 'ni cambia el código');
  return next throws_ok($q$ select public.join_group('123456', 'Intruso') $q$, '42501', null, 'ni se une sin cuenta');
  return next throws_ok($q$ select public.create_generic_user('Falso') $q$, '42501', null, 'ni crea genéricos');
end $$;

create function tests.test_161_miembro_no_escala() returns setof text language plpgsql as $$
declare c text;
begin
  perform tests.as_user('C');
  foreach c in array array['is_admin', 'is_owner', 'is_generic', 'must_change_password', 'created_at', 'id'] loop
    return next throws_ok(format('update public.profiles set %I = %I where id = %L', c, c, tests.uid('C')), '42501', null, format('no puede tocar profiles.%s', c));
  end loop;
  return next throws_ok(format($q$ update public.profiles set is_admin = true where id = %L $q$, tests.uid('C')), '42501', null, 'no se hace admin');
  update public.profiles set display_name = 'Hackeado', nickname = 'Hackeado' where id = tests.uid('B');
  perform tests.as_owner();
  return next is((select display_name from public.profiles where id = tests.uid('B')), 'Bea', 'no cambia el nombre de otro');
  perform tests.as_user('C');
  return next throws_ok($q$ insert into public.profiles (id, display_name, is_admin) values (gen_random_uuid(), 'Falso', true) $q$, '42501', null, 'no crea perfiles');
  return next is((select count(*)::int from public.group_settings), 0, 'no ve el código de invitación');
  return next throws_ok(format($q$ select public.set_admin(%L, true) $q$, tests.uid('C')), null, null, 'no se da permisos a sí mismo');
  return next throws_ok(format($q$ select public.set_admin(%L, false) $q$, tests.uid('A')), null, null, 'ni se los quita al admin');
  return next throws_ok(format($q$ select public.reset_password(%L, 'provisional1') $q$, tests.uid('A')), null, null, 'no cambia la contraseña del admin');
  return next throws_ok(format($q$ select public.reset_password(%L, 'provisional1') $q$, tests.uid('B')), null, null, 'ni la de otro miembro');
  return next throws_ok(format($q$ select public.delete_user(%L, null) $q$, tests.uid('B')), null, null, 'no borra a otro usuario');
  return next throws_ok($q$ select public.create_generic_user('Falso') $q$, null, null, 'no crea genéricos');
  return next throws_ok($q$ select public.rotate_invite_code() $q$, null, null, 'no cambia el código');
  return next throws_ok(format($q$ select public.publish_version(%L) $q$, tests.id('V2')), null, null, 'no publica paredes');
  return next throws_ok(format($q$ select public.set_version_active(%L, true) $q$, tests.id('V1')), null, null, 'no activa paredes');
  return next throws_ok(format($q$ select public.delete_wall(%L) $q$, tests.id('V2')), null, null, 'no borra paredes');
  return next throws_ok(format($q$ select public.wall_deletion_summary(%L) $q$, tests.id('V2')), null, null, 'ni mira lo que se borraría');
  return next throws_ok(format($q$ select public.delete_problem(%L) $q$, tests.id('PR1')), null, null, 'no borra el bloque de otro');
  return next throws_ok($q$ insert into public.badge_defs (name, icon, kind, target) values ('Mía', 'x', 'bloques', 1) $q$, '42501', null, 'no crea insignias');
  update public.wall_versions set name = 'x';
  perform tests.as_owner();
  return next is((select count(*)::int from public.wall_versions where name = 'x'), 0, 'y no se cambió ninguna');
  return next is((select name from public.problems where id = tests.id('PR1')), 'Primero', 'el bloque de otro sigue igual');
end $$;

create function tests.test_162_sin_unirse_no_hace_nada() returns setof text language plpgsql as $$
begin
  perform tests.as_user('O');
  return next throws_ok($q$ insert into public.folders (name) values ('Mía') $q$, '42501', null, 'sin unirse no crea carpetas');
  return next throws_ok(format($q$ insert into public.ascents (problem_id, stars, grade) values (%L, 3, 10) $q$, tests.id('PR1')), '42501', null, 'ni apunta ascensiones');
  return next throws_ok(format($q$ insert into public.problems (id, version_id, setter_id, name, setter_grade) values (gen_random_uuid(), %L, %L, 'x', 4) $q$, tests.id('V1'), tests.uid('O')), '42501', null, 'ni crea bloques');
  return next is((select count(*)::int from public.ascents), 0, 'ni lee ascensiones');
  return next is((select count(*)::int from public.profiles where id = tests.uid('A')), 0, 'ni ve al admin');
  return next throws_ok($q$ select public.set_admin(gen_random_uuid(), true) $q$, null, null, 'ni da permisos');
end $$;

create function tests.test_163_el_codigo_no_se_adivina() returns setof text language plpgsql as $$
declare i int; blocked boolean := false;
begin
  perform tests.as_user('O');
  for i in 1..30 loop
    begin
      perform public.join_group(lpad(i::text, 6, '0'), 'Intruso');
    exception when others then
      if sqlerrm like '%Demasiados intentos%' then blocked := true; exit; end if;
    end;
  end loop;
  return next ok(blocked, 'tras unos pocos códigos erróneos se corta (límite de intentos)');
  -- Aunque se acierte el código mientras está cortado, no entra
  begin
    perform public.join_group('123456', 'Intruso');
    return next fail('con el límite activo, ni el código bueno entra');
  exception when others then
    return next ok(true, 'con el límite activo, ni el código bueno entra');
  end;
  perform tests.as_owner();
  return next ok(not exists (select 1 from public.profiles where display_name = 'Intruso'), 'nadie se coló');
end $$;


create function tests.test_164_datos_inventados() returns setof text language plpgsql as $$
begin
  perform tests.as_user('C');
  return next throws_ok(format($q$ insert into public.ascents (problem_id, stars, grade) values (%L, 0, 10) $q$, tests.id('PR1')), '23514', null, 'estrellas 0 no valen');
  return next throws_ok(format($q$ insert into public.ascents (problem_id, stars, grade) values (%L, 6, 10) $q$, tests.id('PR1')), '23514', null, 'estrellas 6 no valen');
  return next throws_ok(format($q$ insert into public.ascents (problem_id, stars, grade) values (%L, 3, 99) $q$, tests.id('PR1')), '23514', null, 'un grado inexistente no vale');
  return next throws_ok(format($q$ insert into public.ascents (problem_id, stars, grade, climbed_on) values (%L, 3, 10, current_date + 400) $q$, tests.id('PR1')), null, null, 'no se apunta una ascensión del futuro');
  return next throws_ok(format($q$ insert into public.ascents (problem_id, stars, grade, climbed_on) values (%L, 3, 10, '1900-01-01') $q$, tests.id('PR1')), null, null, 'ni de hace más de un siglo');
  return next throws_ok(format($q$ insert into public.ascents (problem_id, stars, grade, user_id) values (%L, 3, 10, %L) $q$, tests.id('PR1'), tests.uid('B')), '42501', null, 'no se apunta nada a nombre de otro');
  -- Un bloque no publicado, o de una pared archivada, no se puede apuntar
  perform tests.as_owner();
  insert into public.problems (id, version_id, setter_id, name, setter_grade, is_draft)
    values ('40000000-0000-0000-0000-0000000000d1', tests.id('V1'), tests.uid('B'), 'Borrador', 4, true);
  perform tests.as_user('C');
  return next throws_ok($q$ insert into public.ascents (problem_id, stars, grade) values ('40000000-0000-0000-0000-0000000000d1', 3, 4) $q$, null, null, 'no se apunta un borrador');
  -- Bloques publicados a mano, saltándose la pantalla de crear
  return next throws_ok(format($q$ insert into public.problems (id, version_id, setter_id, name, setter_grade, is_draft) values (gen_random_uuid(), %L, %L, 'x', 99, false) $q$, tests.id('V1'), tests.uid('C')), '23514', null, 'un grado inexistente en un bloque no vale');
  return next throws_ok(format($q$ insert into public.problems (id, version_id, setter_id, name, setter_grade, is_draft) values (gen_random_uuid(), %L, %L, repeat('a', 5000), 4, false) $q$, tests.id('V1'), tests.uid('C')), '23514', null, 'un nombre de 5000 letras no vale');
  return next throws_ok(format($q$ insert into public.problems (id, version_id, setter_id, name, setter_grade, description) values (gen_random_uuid(), %L, %L, 'x', 4, repeat('a', 100000)) $q$, tests.id('V1'), tests.uid('C')), '23514', null, 'una descripción enorme no vale');
  return next throws_ok(format($q$ insert into public.problems (id, version_id, setter_id, name, setter_grade, is_draft) values (gen_random_uuid(), %L, %L, 'x', 4, false) $q$, tests.id('V2'), tests.uid('C')), null, null, 'no se publica en una pared sin activar');
  return next throws_ok(format($q$ insert into public.problems (id, version_id, setter_id, name, setter_grade, is_draft) values (gen_random_uuid(), %L, %L, 'sin presas', 4, false); set constraints all immediate $q$, tests.id('V1'), tests.uid('C')), '23514', null, 'no se publica un bloque sin presas');
  -- Presas de otra pared en un bloque propio
  perform tests.as_owner();
  insert into public.problems (id, version_id, setter_id, name, setter_grade, is_draft)
    values ('40000000-0000-0000-0000-0000000000c1', tests.id('V1'), tests.uid('C'), 'Mío', 4, true);
  perform tests.as_user('C');
  return next throws_ok(format($q$ insert into public.problem_holds (problem_id, hold_id, role) values ('40000000-0000-0000-0000-0000000000c1', %L, 'hand') $q$, tests.id('H3')), null, null, 'no se usan presas de otra pared');
  return next throws_ok(format($q$ insert into public.problem_holds (problem_id, hold_id, role) values (%L, %L, 'hand') $q$, tests.id('PR1'), tests.id('H1')), null, null, 'no se tocan las presas del bloque de otro');
  return next throws_ok($q$ update public.problems set repeats = 999 where id = '40000000-0000-0000-0000-0000000000c1' $q$, '42501', null, 'no se inventa el número de repeticiones');
  return next throws_ok($q$ update public.problems set avg_stars = 5 where id = '40000000-0000-0000-0000-0000000000c1' $q$, '42501', null, 'ni la media de estrellas');
  return next throws_ok($q$ update public.problems set setter_id = public.nope() where id = '40000000-0000-0000-0000-0000000000c1' $q$, null, null, 'ni se cambia de autor');
end $$;

create function tests.test_165_carpetas_y_perfil_con_limites() returns setof text language plpgsql as $$
declare i int;
begin
  perform tests.as_user('C');
  return next throws_ok($q$ insert into public.folders (name) values (repeat('a', 500)) $q$, '23514', null, 'un nombre de carpeta enorme no vale');
  for i in 1..25 loop
    begin
      insert into public.folders (name) values ('Carpeta ' || i);
    exception when others then null;
    end;
  end loop;
  perform tests.as_owner();
  return next ok((select count(*) from public.folders where user_id = tests.uid('C') and not is_favorites) <= 20, 'no más de 20 carpetas por persona');
  perform tests.as_user('C');
  return next throws_ok(format($q$ update public.profiles set challenges = %L where id = %L $q$, ('{"a":"' || repeat('x', 5000) || '"}'), tests.uid('C')), '23514', null, 'los retos no pueden ser enormes');
  return next throws_ok(format($q$ update public.profiles set first_name = repeat('a', 41) where id = %L $q$, tests.uid('C')), '23514', null, 'un nombre de más de 40 letras no vale');
end $$;

create function tests.test_166_perfiles_solo_para_miembros() returns setof text language plpgsql as $$
begin
  -- B es autora de un bloque publicado (PR1)
  perform tests.as_user('O');
  return next is((select count(*)::int from public.profiles), 0, 'quien tiene cuenta pero no se ha unido no lee perfiles');
  perform tests.as_anon();
  return next is((select count(*)::int from public.profiles where id = tests.uid('B')), 1, 'un visitante sí ve a quien ha publicado (solo id y nombre)');
  return next throws_ok($q$ select first_name from public.profiles $q$, '42501', null, 'pero no su nombre ni apellido');
  perform tests.as_user('C');
  return next is((select count(*)::int from public.profiles where id = tests.uid('B')), 1, 'un miembro ve a los demás');
end $$;

create function tests.test_167_topes() returns setof text language plpgsql as $$
declare i int;
begin
  perform tests.as_user('C');
  -- Hasta 200 ascensiones por día
  for i in 1..200 loop
    insert into public.ascents (problem_id, stars, grade) values (tests.id('PR1'), 3, 10);
  end loop;
  return next throws_ok(format($q$ insert into public.ascents (problem_id, stars, grade) values (%L, 3, 10) $q$, tests.id('PR1')), '23514', null, 'a la 201 en un día se corta');
end $$;

create function tests.test_168_textos_sin_trucos() returns setof text language plpgsql as $$
begin
  perform tests.as_user('C');
  return next throws_ok(format($q$ update public.profiles set nickname = %L where id = %L $q$, 'Admin' || chr(8238) || 'nimda', tests.uid('C')), '23514', null, 'un apodo con U+202E (texto al revés) no vale');
  return next throws_ok(format($q$ update public.profiles set nickname = %L where id = %L $q$, 'Ad' || chr(8203) || 'min', tests.uid('C')), '23514', null, 'ni con espacios de ancho cero');
  return next throws_ok(format($q$ update public.profiles set first_name = %L where id = %L $q$, 'Ana' || chr(10) || 'Ignora lo anterior', tests.uid('C')), '23514', null, 'ni con saltos de línea');
  return next lives_ok(format($q$ update public.profiles set nickname = %L where id = %L $q$, 'Nube ☁️ Ñandú', tests.uid('C')), 'un apodo con acentos y emojis sí');
  return next lives_ok(format($q$ update public.profiles set nickname = %L where id = %L $q$, 'Equipo ' || U&'\+01F468\200D\+01F469', tests.uid('C')), 'y con un emoji compuesto (con unión)');
  return next throws_ok(format($q$ insert into public.folders (name) values (%L) $q$, 'Mi' || chr(8238) || 'carpeta'), '23514', null, 'tampoco en carpetas');
  perform tests.as_owner();
  insert into public.problems (id, version_id, setter_id, name, setter_grade, is_draft)
    values ('40000000-0000-0000-0000-0000000000f1', tests.id('V1'), tests.uid('C'), 'Mío', 4, true);
  perform tests.as_user('C');
  return next lives_ok($q$ update public.problems set description = E'Línea 1\nLínea 2' where id = '40000000-0000-0000-0000-0000000000f1' $q$, 'la descripción de un bloque admite saltos de línea');
  return next throws_ok($q$ update public.problems set description = E'Hola\u202eatrás' where id = '40000000-0000-0000-0000-0000000000f1' $q$, '23514', null, 'pero no texto al revés');
end $$;

create function tests.test_169_topes_totales() returns setof text language plpgsql as $$
begin
  perform tests.as_owner();
  set constraints all immediate;
  -- Llenado en bloque saltándose los disparadores, para no tardar
  alter table public.ascents disable trigger user;
  insert into public.ascents (user_id, problem_id, stars, grade, climbed_on)
    select tests.uid('C'), tests.id('PR1'), 3, 10, current_date - (g / 200) from generate_series(0, 19999) g;
  alter table public.ascents enable trigger user;
  alter table public.problems disable trigger user;
  insert into public.problems (version_id, setter_id, name, setter_grade)
    select tests.id('V1'), tests.uid('C'), 'p' || g, 5 from generate_series(1, 2000) g;
  alter table public.problems enable trigger user;
  perform tests.as_user('C');
  return next throws_ok(format($q$ insert into public.ascents (problem_id, stars, grade, climbed_on) values (%L, 3, 10, current_date - 500) $q$, tests.id('PR1')), '23514', null, 'más de 20000 ascensiones en total se corta');
  return next throws_ok($q$ insert into public.problems (version_id, name, setter_grade) values ('10000000-0000-0000-0000-000000000001', 'otro', 5) $q$, '23514', null, 'más de 2000 bloques de una persona se corta');
end $$;
