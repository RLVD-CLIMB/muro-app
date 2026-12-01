-- El admin elimina cuentas; los bloques publicados pasan a un genérico. Permisos del principal. Datos de partida en fixture.sql.

-- A es el administrador principal (en la base real ya hay otro: se le quita dentro de la prueba)
create function tests.principal() returns void language plpgsql as $$
begin
  perform tests.as_owner();
  update public.profiles set is_owner = false where is_owner;
  update public.profiles set is_owner = true where id = tests.uid('A');
end $$;

create function tests.generico(nombre text) returns uuid language plpgsql as $$
declare
  g uuid;
begin
  perform tests.as_user('A');
  g := public.create_generic_user(nombre);
  perform tests.as_owner();
  return g;
end $$;

create function tests.historial() returns uuid language plpgsql as $$
declare
  draft uuid;
begin
  perform tests.as_owner();
  insert into public.ascents (problem_id, user_id, stars, grade) values
    (tests.id('PR1'), tests.uid('B'), 4, 10), (tests.id('PR1'), tests.uid('C'), 5, 10);
  perform tests.as_user('B');
  insert into public.folders (name) values ('De Bea');
  draft := public.save_problem(null, '', 9::smallint, '', 'marked',
    jsonb_build_array(jsonb_build_object('hold_id', tests.id('H1'), 'role', 'start')), true);
  -- Pared anterior: las protecciones de solo lectura no deben impedirlo
  perform tests.as_owner();
  perform set_config('muro.publishing', 'on', true);
  update public.wall_versions set is_active = false where id = tests.id('V1');
  perform set_config('muro.publishing', '', true);
  return draft;
end $$;

create function tests.test_110_solo_el_admin() returns setof text language plpgsql as $$
begin
  perform tests.historial();
  perform tests.as_user('C');
  return next throws_ok(format($q$ select public.delete_user(%L) $q$, tests.uid('B')),
    '42501', 'Solo el admin puede eliminar usuarios', 'un miembro no elimina a nadie');
  return next throws_ok($q$ select public.create_generic_user('x') $q$,
    '42501', 'Solo el admin puede crear usuarios genéricos', 'ni crea genéricos');
  perform tests.as_anon();
  return next throws_ok(format($q$ select public.delete_user(%L) $q$, tests.uid('B')), '42501', null, 'ni un visitante');
  perform tests.as_user('A');
  return next throws_ok(format($q$ select public.delete_user(%L) $q$, tests.uid('A')),
    'P0001', 'No se puede eliminar a un administrador', 'ni el admin a sí mismo');
  return next throws_ok($q$ select public.delete_user(gen_random_uuid()) $q$, 'P0001', 'Ese usuario no existe', 'ni a quien no está');
  return next throws_ok(format($q$ select public.delete_user(%L) $q$, tests.uid('B')),
    'P0001', 'Elige el usuario genérico que se queda sus bloques', 'con bloques hay que elegir destino');
  return next throws_ok(format($q$ select public.delete_user(%L, %L) $q$, tests.uid('B'), tests.uid('C')),
    'P0001', 'Los bloques solo pueden pasar a un usuario genérico', 'y no vale una persona');
end $$;

create function tests.test_111_borra_la_cuenta_y_conserva_los_bloques() returns setof text language plpgsql as $$
declare
  draft uuid := tests.historial();
  g uuid := tests.generico('Antiguos');
  otro uuid := tests.generico('Otro');
begin
  perform tests.as_user('A');
  return next lives_ok(format($q$ select public.delete_user(%L, %L) $q$, tests.uid('B'), g), 'el admin elimina a un miembro');
  perform tests.as_owner();
  return next is((select count(*)::int from auth.users where id = tests.uid('B')), 0, 'la cuenta desaparece');
  return next is((select count(*)::int from public.profiles where id = tests.uid('B')), 0, 'y su perfil');
  return next is((select setter_id from public.problems where id = tests.id('PR1')), g, 'su bloque publicado pasa al genérico');
  return next is((select count(*)::int from public.problem_holds where problem_id = tests.id('PR1')), 2, 'entero');
  return next is((select count(*)::int from public.ascents where problem_id = tests.id('PR1')), 1,
    'se quedan las repeticiones de los demás, no las suyas');
  return next is((select repeats from public.problems where id = tests.id('PR1')), 1, 'y el contador al día');
  return next is((select count(*)::int from public.problems where id = draft), 0, 'sus borradores se borran');
  return next is((select count(*)::int from public.folders where user_id = tests.uid('B')), 0, 'y sus carpetas');
  return next is(coalesce(current_setting('muro.admin_delete', true), '') || coalesce(current_setting('muro.reassign', true), ''),
    '', 'las marcas quedan apagadas');
  -- Un genérico con bloques: pasan a otro y desaparece
  perform tests.as_user('A');
  return next lives_ok(format($q$ select public.delete_user(%L, %L) $q$, g, otro), 'también se borra un genérico');
  perform tests.as_owner();
  return next is((select count(*)::int from public.profiles where id = g), 0, 'borrado');
end $$;

create function tests.test_113_permisos() returns setof text language plpgsql as $$
declare
  g uuid := tests.generico('Antiguos');
begin
  perform tests.principal();
  perform tests.as_user('B');
  return next throws_ok(format($q$ select public.set_admin(%L, true) $q$, tests.uid('B')),
    '42501', 'Solo el administrador principal cambia los permisos', 'un miembro no se da permisos');
  return next throws_ok(format($q$ update public.profiles set is_admin = true where id = %L $q$, tests.uid('B')),
    '42501', null, 'ni a mano');
  perform tests.as_user('A');
  return next lives_ok(format($q$ select public.set_admin(%L, true) $q$, tests.uid('B')), 'el principal da el permiso');
  return next throws_ok(format($q$ select public.set_admin(%L, false) $q$, tests.uid('A')),
    'P0001', 'El administrador principal no se puede cambiar', 'y no se lo quita a sí mismo');
  return next throws_ok(format($q$ select public.set_admin(%L, true) $q$, g),
    'P0001', 'Un usuario genérico no puede ser administrador', 'un genérico no manda');
  perform tests.as_user('B');
  return next lives_ok($q$ select public.create_generic_user('De Bea') $q$, 'el nuevo admin ya gestiona');
  return next throws_ok(format($q$ select public.set_admin(%L, true) $q$, tests.uid('C')),
    '42501', 'Solo el administrador principal cambia los permisos', 'pero no reparte permisos');
  perform tests.as_user('A');
  perform public.set_admin(tests.uid('B'), false);
  perform tests.as_user('B');
  return next throws_ok($q$ select public.create_generic_user('No') $q$,
    '42501', 'Solo el admin puede crear usuarios genéricos', 'al quitárselo deja de poder');
end $$;

create function tests.test_114_borrar_la_cuenta_por_fuera() returns setof text language plpgsql as $$
begin
  perform tests.as_owner();
  delete from auth.users where id = tests.uid('C');
  return next is((select count(*)::int from public.profiles where id = tests.uid('C')), 0,
    'sin la clave ajena, el perfil se sigue borrando con la cuenta');
end $$;

create function tests.test_112_la_marca_no_basta() returns setof text language plpgsql as $$
begin
  perform tests.historial();
  perform tests.as_user('B');
  perform set_config('muro.reassign', 'on', true);
  update public.problems set name = 'Colado' where id = tests.id('PR1');
  perform tests.as_owner();
  return next is((select name from public.problems where id = tests.id('PR1')), 'Primero', 'un miembro no se salta nada');
exception when raise_exception then
  return next pass('un miembro no se salta nada: la base lo rechaza');
end $$;
