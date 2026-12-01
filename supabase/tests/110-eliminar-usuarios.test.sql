-- El admin elimina cuentas; los bloques publicados pasan a él. Datos de partida en fixture.sql.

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
  perform tests.as_anon();
  return next throws_ok(format($q$ select public.delete_user(%L) $q$, tests.uid('B')), '42501', null, 'ni un visitante');
  perform tests.as_user('A');
  return next throws_ok(format($q$ select public.delete_user(%L) $q$, tests.uid('A')),
    'P0001', 'No se puede eliminar a un administrador', 'ni el admin a sí mismo');
  return next throws_ok($q$ select public.delete_user(gen_random_uuid()) $q$, 'P0001', 'Ese usuario no existe', 'ni a quien no está');
end $$;

create function tests.test_111_borra_la_cuenta_y_conserva_los_bloques() returns setof text language plpgsql as $$
declare
  draft uuid := tests.historial();
begin
  perform tests.as_user('A');
  return next lives_ok(format($q$ select public.delete_user(%L) $q$, tests.uid('B')), 'el admin elimina a un miembro');
  perform tests.as_owner();
  return next is((select count(*)::int from auth.users where id = tests.uid('B')), 0, 'la cuenta desaparece');
  return next is((select count(*)::int from public.profiles where id = tests.uid('B')), 0, 'y su perfil');
  return next is((select setter_id from public.problems where id = tests.id('PR1')), tests.uid('A'),
    'su bloque publicado pasa al admin');
  return next is((select count(*)::int from public.problem_holds where problem_id = tests.id('PR1')), 2, 'entero');
  return next is((select count(*)::int from public.ascents where problem_id = tests.id('PR1')), 1,
    'se quedan las repeticiones de los demás, no las suyas');
  return next is((select repeats from public.problems where id = tests.id('PR1')), 1, 'y el contador al día');
  return next is((select count(*)::int from public.problems where id = draft), 0, 'sus borradores se borran');
  return next is((select count(*)::int from public.folders where user_id = tests.uid('B')), 0, 'y sus carpetas');
  return next is(coalesce(current_setting('muro.admin_delete', true), '') || coalesce(current_setting('muro.reassign', true), ''),
    '', 'las marcas quedan apagadas');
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
