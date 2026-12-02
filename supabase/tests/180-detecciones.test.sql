-- Las detecciones crudas de cada panel solo las ve y escribe el administrador. Datos de partida en fixture.sql.

create function tests.test_180_detecciones() returns setof text language plpgsql as $$
begin
  perform tests.as_user('A');
  return next lives_ok(format($q$ insert into public.panel_detections (panel_id, shapes, candidates, provider, input_size)
    values (%L, '[{"type":"ellipse","cx":1,"cy":2,"rx":3,"ry":4,"rot":0}]', '[]', 'webgpu', 2560) $q$, tests.id('P1')), 'el admin guarda la detección de un panel');
  return next throws_ok(format($q$ insert into public.panel_detections (panel_id, shapes, provider, input_size) values (%L, '[]', 'wasm', 2560) $q$, tests.id('P1')),
    '23505', null, 'un panel solo tiene una');
  return next throws_ok(format($q$ insert into public.panel_detections (panel_id, shapes, provider, input_size) values (%L, '{}', 'wasm', 2560) $q$, tests.id('P2')),
    '23514', null, 'las formas deben ser una lista');
  return next throws_ok(format($q$ insert into public.panel_detections (panel_id, shapes, provider, input_size) values (%L, '[]', 'wasm', 0) $q$, tests.id('P2')),
    '23514', null, 'el tamaño de entrada tiene que ser razonable');
  return next ok((select count(*) from public.panel_detections where panel_id = tests.id('P1')) = 1, 'el admin la lee');

  perform tests.as_user('B');
  return next ok((select count(*) from public.panel_detections where panel_id = tests.id('P1')) = 0, 'un miembro no la ve');
  return next throws_ok(format($q$ insert into public.panel_detections (panel_id, shapes, provider, input_size) values (%L, '[]', 'wasm', 2560) $q$, tests.id('P2')),
    '42501', null, 'un miembro no la escribe');

  perform tests.as_anon();
  return next throws_ok('select * from public.panel_detections', '42501', null, 'un visitante no la lee');

  -- P2 no tiene presas en ningún bloque, así que se puede borrar
  perform tests.as_user('A');
  insert into public.panel_detections (panel_id, shapes, provider, input_size) values (tests.id('P2'), '[]', 'wasm', 2560);
  delete from public.panels where id = tests.id('P2');
  return next ok((select count(*) from public.panel_detections where panel_id = tests.id('P2')) = 0, 'al borrar el panel se borra su detección');
end $$;
