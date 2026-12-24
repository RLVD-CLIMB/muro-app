-- El alta de un rocódromo de principio a fin, cada uno con su papel:
-- B lo pide y lo lleva, A lo aprueba y monta la primera pared, C escala en él, O no tiene perfil.
create function tests.alta_pared(nombre text, s uuid) returns uuid language plpgsql as $$
declare w uuid;
begin
  -- Como la app: el identificador lo pone la base
  insert into public.wall_versions (name, site_id, is_private) values (nombre, s, true) returning id into w;
  insert into storage.objects (bucket_id, name) values ('wall-photos', w || '/cara.jpg');
  insert into public.panels (id, version_id, position, name, angle_deg, image_path, width_px, height_px, grid_cols, grid_rows, px_per_step, outline)
    values (w, w, 1, 'Frontal', 30, w || '/cara.jpg', 1000, 1200, 10, 12, 100, '[{"x":0,"y":0},{"x":1000,"y":0},{"x":1000,"y":1200}]');
  insert into public.holds (id, panel_id, shape)
    select (left(w::text, 35) || n)::uuid, w, '{"type":"ellipse","cx":100,"cy":100,"rx":10,"ry":10,"rot":0}' from generate_series(1, 2) n;
  return w;
end $$;

create function tests.test_460_alta() returns setof text language plpgsql as $$
declare
  r constant uuid := '60000000-0000-0000-0000-000000000009';
  w1 uuid;
  w2 uuid;
  photo text := tests.uid('B') || '/' || r || '/70000000-0000-0000-0000-000000000001.jpg';
  s uuid;
  wall_code text;
  p uuid;
begin
  perform tests.as_owner();
  update public.profiles set is_owner = false where is_owner;
  update public.profiles set is_owner = true where id = tests.uid('A');
  update public.subscriptions set plans = '{basica}' where user_id in (tests.uid('B'), tests.uid('C'));

  -- Lo pide
  perform tests.as_user('B');
  insert into storage.objects (bucket_id, name) values ('site-requests', photo);
  s := public.request_site(r, 'Roco nuevo', 'rocodromo', 43.3, -2.9, array[photo]);

  -- Se aprueba para que lo lleve quien lo pidió, y aparte se le da el plan
  perform tests.as_user('A');
  perform public.approve_site_request(r, array[tests.uid('B')]);
  perform tests.as_user('B');
  return next throws_ok(format($q$ select tests.alta_pared('Sin plan', %L) $q$, s), '42501', null, 'aprobado, pero sin el plan todavía no monta paredes');
  perform tests.as_user('A');
  perform public.set_subscription(tests.uid('B'), '{basica,sitio}');

  -- La primera pared la monta el administrador general
  w1 := tests.alta_pared('Principal', s);
  perform tests.as_user('B');
  return next is((select count(*)::int from public.wall_versions where id = w1), 1, 'quien lo lleva ve la pared que se le prepara');
  return next is((select count(*)::int from storage.objects where name = w1 || '/cara.jpg'), 1, 'con su foto');
  perform public.publish_version(w1);
  select code into wall_code from public.wall_codes where version_id = w1;
  return next ok(wall_code ~ '^[0-9]{6}$', 'la publica y tiene su código');

  -- Quien no tiene el código no ve nada; con él, escala
  perform tests.as_user('C');
  return next is((select count(*)::int from public.wall_versions where id = w1), 0, 'sin código no se ve');
  return next is(public.redeem_wall_code(wall_code) ->> 'site', 'Roco nuevo', 'con el código entra');
  return next is((select count(*)::int from storage.objects where name = w1 || '/cara.jpg'), 1, 'y ve la foto');
  p := public.save_problem(null, 'El primero', 10::smallint, '', 'marked',
    jsonb_build_array(jsonb_build_object('hold_id', left(w1::text, 35) || 1, 'role', 'start'), jsonb_build_object('hold_id', left(w1::text, 35) || 2, 'role', 'top')));
  return next is((select version_id from public.problems where id = p), w1, 'crea un bloque en esa pared');
  perform tests.as_user('B');
  return next lives_ok(format($q$ insert into public.ascents (problem_id, user_id, stars, grade) values (%L, %L, 3, 10) $q$, p, tests.uid('B')), 'quien lo lleva también escala sin meter su propio código');
  return next is((select count(*)::int from public.site_people(s)), 1, 've quién ha entrado');

  -- Meses después cambia el muro él solo
  w2 := tests.alta_pared('De primavera', s);
  return next isnt(w2, null, 'monta otra pared');
  perform public.publish_version(w2);
  return next is((select code from public.wall_codes where version_id = w2), wall_code, 'con el cartel de siempre');
  perform tests.as_user('C');
  return next is((select count(*)::int from public.wall_versions where id in (w1, w2)), 2, 'quien escalaba sigue dentro y conserva la antigua');
  return next throws_ok(format($q$ insert into public.ascents (problem_id, user_id, stars, grade) values (%L, %L, 3, 10) $q$, p, tests.uid('C')), 'P0001', 'La versión está archivada y es de solo lectura', 'en la antigua ya no se apunta');

  -- Desde fuera
  perform tests.as_anon();
  return next is((select count(*)::int from public.wall_versions where id in (w1, w2)), 0, 'un visitante no ve sus paredes');
end $$;
