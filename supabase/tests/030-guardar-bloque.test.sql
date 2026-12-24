-- save_problem: guardar un bloque y sus presas de una vez. Datos de partida en fixture.sql.

create function tests.test_40_crear_bloque() returns setof text language plpgsql as $$
declare
  nuevo uuid;
begin
  perform tests.as_user('C');
  nuevo := public.save_problem(null, 'Travesía', 11::smallint, 'Sin talón', 'free',
    jsonb_build_array(
      jsonb_build_object('hold_id', tests.id('H1'), 'role', 'start'),
      jsonb_build_object('hold_id', tests.id('H2'), 'role', 'top')));
  return next ok(nuevo is not null, 'devuelve el id del bloque');
  return next is((select setter_id from public.problems where id = nuevo), tests.uid('C'), 'el autor es quien lo crea');
  return next is((select version_id from public.problems where id = nuevo), tests.id('V1'), 'va a la pared actual');
  return next is((select feet_rule from public.problems where id = nuevo), 'free', 'guarda la regla de pies');
  return next is((select count(*)::int from public.problem_holds where problem_id = nuevo), 2, 'guarda sus presas');
end $$;

create function tests.test_41_validaciones() returns setof text language plpgsql as $$
begin
  perform tests.as_user('C');
  return next throws_ok(format($q$ select public.save_problem(null, 'Sin top', 10::smallint, '', 'marked',
    jsonb_build_array(jsonb_build_object('hold_id', %L, 'role', 'start'))) $q$, tests.id('H1')),
    'P0001', 'Marca al menos una presa de top', 'exige top');
  return next throws_ok(format($q$ select public.save_problem(null, 'Sin salida', 10::smallint, '', 'marked',
    jsonb_build_array(jsonb_build_object('hold_id', %L, 'role', 'top'))) $q$, tests.id('H2')),
    'P0001', 'Marca al menos una presa de salida', 'exige salida');
  return next throws_ok(format($q$ select public.save_problem(null, '  ', 10::smallint, '', 'marked',
    jsonb_build_array(jsonb_build_object('hold_id', %L, 'role', 'start'), jsonb_build_object('hold_id', %L, 'role', 'top'))) $q$,
    tests.id('H1'), tests.id('H2')), 'P0001', 'Ponle nombre', 'exige nombre');
end $$;

create function tests.test_42_todo_o_nada() returns setof text language plpgsql as $$
declare
  antes int := (select count(*) from public.problems);
begin
  perform tests.as_user('C');
  -- H3 es de otra versión: falla al insertar sus presas, y el bloque no debe quedar a medias
  return next throws_ok(format($q$ select public.save_problem(null, 'Mezcla', 10::smallint, '', 'marked',
    jsonb_build_array(jsonb_build_object('hold_id', %L, 'role', 'start'), jsonb_build_object('hold_id', %L, 'role', 'top'))) $q$,
    tests.id('H1'), tests.id('H3')), 'P0001', null, 'una presa de otra pared se rechaza');
  -- Se cuenta como al principio: como C no se ven los borradores ajenos que ya hubiera
  perform tests.as_owner();
  return next is((select count(*)::int from public.problems), antes, 'y no queda ningún bloque a medias');
end $$;

create function tests.test_43_editar_bloque() returns setof text language plpgsql as $$
begin
  perform tests.as_user('B');
  perform public.save_problem(tests.id('PR1'), 'Primero renombrado', 12::smallint, 'Nuevo', 'marked',
    jsonb_build_array(
      jsonb_build_object('hold_id', tests.id('H2'), 'role', 'start'),
      jsonb_build_object('hold_id', tests.id('H1'), 'role', 'top')));
  return next is((select name from public.problems where id = tests.id('PR1')), 'Primero renombrado', 'el autor lo edita');
  return next is((select role from public.problem_holds where problem_id = tests.id('PR1') and hold_id = tests.id('H1')), 'top',
    'las presas se sustituyen');
  perform tests.as_user('C');
  return next throws_ok(format($q$ select public.save_problem(%L, 'Robado', 10::smallint, '', 'marked',
    jsonb_build_array(jsonb_build_object('hold_id', %L, 'role', 'start'), jsonb_build_object('hold_id', %L, 'role', 'top'))) $q$,
    tests.id('PR1'), tests.id('H1'), tests.id('H2')), 'P0001', 'Solo el autor o el admin pueden editar este bloque',
    'otro miembro no puede editarlo');
  perform tests.as_user('A');
  return next lives_ok(format($q$ select public.save_problem(%L, 'Corregido por admin', 10::smallint, '', 'marked',
    jsonb_build_array(jsonb_build_object('hold_id', %L, 'role', 'start'), jsonb_build_object('hold_id', %L, 'role', 'top'))) $q$,
    tests.id('PR1'), tests.id('H1'), tests.id('H2')), 'el admin sí');
end $$;

create function tests.test_44_sin_pared_o_sin_cuenta() returns setof text language plpgsql as $$
begin
  perform tests.as_anon();
  return next throws_ok($q$ select public.save_problem(null, 'X', 10::smallint, '', 'marked', '[]'::jsonb) $q$,
    '42501', null, 'sin cuenta no se puede');
  perform tests.as_owner();
  perform set_config('muro.publishing', 'on', true);
  update public.wall_versions set is_active = false;
  perform set_config('muro.publishing', '', true);
  perform tests.as_user('C');
  return next throws_ok(format($q$ select public.save_problem(null, 'X', 10::smallint, '', 'marked',
    jsonb_build_array(jsonb_build_object('hold_id', %L, 'role', 'start'), jsonb_build_object('hold_id', %L, 'role', 'top'))) $q$,
    tests.id('H1'), tests.id('H2')), 'P0001', 'La versión está archivada y es de solo lectura', 'con la pared apagada no se crean bloques');
  return next throws_ok($q$ select public.save_problem(null, '', 10::smallint, '', 'marked', '[]'::jsonb, true) $q$,
    'P0001', 'No hay ninguna pared activa', 'ni un borrador vacío sin ninguna pared');
end $$;
