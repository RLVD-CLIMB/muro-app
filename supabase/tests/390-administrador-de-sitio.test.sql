-- Quien lleva un rocódromo gestiona sus paredes y nada más. B lleva S1 (V1 y V2); V3 está en S2, que es de otro.
create function tests.site(what text) returns uuid language sql immutable as $$
  select (case what
    when 'S1' then '50000000-0000-0000-0000-000000000001'
    when 'S2' then '50000000-0000-0000-0000-000000000002'
    when 'V3' then '10000000-0000-0000-0000-000000000003'
    when 'P3' then '20000000-0000-0000-0000-000000000003'
    when 'PR3' then '40000000-0000-0000-0000-000000000003'
  end)::uuid
$$;

create function tests.other_site() returns void language plpgsql as $$
begin
  insert into public.sites (id, name, kind, is_private, status) values (tests.site('S2'), 'Otro muro', 'rocodromo', true, 'aprobado');
  perform set_config('muro.publishing', 'on', true);
  insert into public.wall_versions (id, name, is_active, published_at, site_id, is_private)
    values (tests.site('V3'), 'Pared ajena', true, now(), tests.site('S2'), true);
  perform set_config('muro.publishing', '', true);
  insert into public.panels (id, version_id, position, name, angle_deg, image_path, width_px, height_px, grid_cols, grid_rows, px_per_step, outline)
    select tests.site('P3'), tests.site('V3'), 1, 'Frontal', 30, tests.site('V3') || '/p3.jpg', 1000, 1200, 10, 12, 100, outline from public.panels where id = tests.id('P1');
  insert into public.holds (id, panel_id, shape)
    select h.id, tests.site('P3'), '{"type":"ellipse","cx":100,"cy":100,"rx":10,"ry":10,"rot":0}'
      from (values ('30000000-0000-0000-0000-000000000031'::uuid), ('30000000-0000-0000-0000-000000000032'::uuid)) h (id);
  insert into public.problems (id, version_id, setter_id, name, setter_grade) values (tests.site('PR3'), tests.site('V3'), tests.uid('C'), 'Ajeno', 10);
  insert into public.problem_holds (problem_id, hold_id, role) values
    (tests.site('PR3'), '30000000-0000-0000-0000-000000000031', 'start'), (tests.site('PR3'), '30000000-0000-0000-0000-000000000032', 'top');
end $$;

create function tests.give_site(plan boolean default true) returns void language plpgsql as $$
begin
  perform tests.as_owner();
  insert into public.site_admins (site_id, user_id) values (tests.site('S1'), tests.uid('B')) on conflict do nothing;
  update public.subscriptions set plans = case when plan then '{basica,sitio}'::text[] else '{basica}'::text[] end where user_id = tests.uid('B');
end $$;

-- Hacen falta las tres cosas: llevarlo, tener la suscripción y que esté aprobado
create function tests.test_390_dos_carriles() returns setof text language plpgsql as $$
begin
  perform tests.as_owner();
  update public.subscriptions set plans = '{basica,sitio}' where user_id = tests.uid('B');
  perform tests.as_user('B');
  return next ok(not private.manages_site(tests.site('S1')), 'solo con la suscripción, no');
  perform tests.give_site(false);
  perform tests.as_user('B');
  return next ok(not private.manages_site(tests.site('S1')), 'solo por llevarlo, tampoco');
  return next is((select count(*)::int from public.wall_versions where id = tests.id('V2')), 0, 'ni ve lo que se prepara');
  perform tests.give_site();
  update public.sites set status = 'pendiente' where id = tests.site('S1');
  perform tests.as_user('B');
  return next ok(not private.manages_site(tests.site('S1')), 'sin aprobar, tampoco');
  perform tests.as_owner();
  update public.sites set status = 'aprobado' where id = tests.site('S1');
  perform tests.as_user('B');
  return next ok(private.manages_site(tests.site('S1')), 'con las tres cosas, sí');
  perform tests.as_user('C');
  return next ok(not private.manages_site(tests.site('S1')), 'los demás, no');
  perform tests.as_user('A');
  return next ok(private.manages_site(tests.site('S1')), 'el administrador general, siempre');
  perform tests.as_anon();
  return next ok(not private.manages_site(tests.site('S1')), 'sin cuenta, no');
end $$;

create function tests.test_390_lo_suyo() returns setof text language plpgsql as $$
declare
  shape jsonb := '{"type":"ellipse","cx":100,"cy":100,"rx":10,"ry":10,"rot":0}';
  outline jsonb := '[{"x":0,"y":0},{"x":1000,"y":0},{"x":1000,"y":1200},{"x":0,"y":1200}]';
  w uuid;
  pan uuid;
  h uuid;
  old_code text;
  n int;
begin
  perform tests.as_owner();
  perform tests.other_site();
  perform tests.give_site();
  perform tests.as_user('B');

  insert into public.wall_versions (name, site_id, is_private) values ('Nueva', tests.site('S1'), true) returning id into w;
  return next is((select name from public.wall_versions where id = w), 'Nueva', 'crea una pared y la ve');
  insert into public.panels (version_id, position, name, angle_deg, image_path, width_px, height_px, grid_cols, grid_rows, px_per_step, outline)
    values (w, 1, 'Frontal', 20, w || '/a.jpg', 1000, 1200, 10, 12, 100, outline) returning id into pan;
  insert into public.holds (panel_id, shape) values (pan, shape) returning id into h;
  update public.holds x set shape = jsonb_set(x.shape, '{rx}', '20') where x.id = h;
  return next is((select (x.shape ->> 'rx')::int from public.holds x where x.id = h), 20, 'pone y corrige presas');
  insert into storage.objects (bucket_id, name) values ('wall-photos', w || '/a.jpg');
  return next is((select count(*)::int from storage.objects where name = w || '/a.jpg'), 1, 'sube su foto y la ve');

  perform public.publish_version(w, true);
  return next ok((select is_active from public.wall_versions where id = w), 'la publica');
  perform public.set_version_active(w, false);
  return next ok(not (select is_active from public.wall_versions where id = w), 'la quita');
  perform public.set_version_active(w, true, true);
  select code into old_code from public.wall_codes where version_id = w;
  return next ok(old_code ~ '^[0-9]{6}$', 'lee su código');
  return next isnt(public.rotate_wall_code(w), old_code, 'y lo cambia');
  update public.wall_versions set is_private = false where id = w;
  return next ok(not (select is_private from public.wall_versions where id = w), 'la hace pública');
  perform public.rename_site(tests.site('S1'), '  Mi rocódromo ');
  return next is((select name from public.sites where id = tests.site('S1')), 'Mi rocódromo', 'cambia el nombre del rocódromo');

  -- Bloques de otros en su pared: los borra, pero no los cambia
  perform tests.as_owner();
  insert into public.problems (id, version_id, setter_id, name, setter_grade, is_draft) values ('40000000-0000-0000-0000-000000000009', w, tests.uid('C'), 'De Carlos', 10, true);
  perform tests.as_user('B');
  update public.problems set name = 'Cambiado' where id = '40000000-0000-0000-0000-000000000009';
  perform tests.as_owner();
  return next is((select name from public.problems where id = '40000000-0000-0000-0000-000000000009'), 'De Carlos', 'no cambia un bloque de otro');
  perform tests.as_user('B');
  perform public.delete_problem('40000000-0000-0000-0000-000000000009');
  perform tests.as_owner();
  return next is((select count(*)::int from public.problems where id = '40000000-0000-0000-0000-000000000009'), 0, 'pero sí lo borra');
  perform tests.as_user('B');
  return next is((public.wall_deletion_summary(w) ->> 'problems')::int, 0, 've qué se borraría');
  return next is(public.delete_wall(w), array[w || '/a.jpg'], 'y borra la pared');
  select count(*) into n from public.wall_versions where id = w;
  return next is(n, 0, 'ya no está');
end $$;

create function tests.test_390_lo_ajeno() returns setof text language plpgsql as $$
declare
  shape jsonb := '{"type":"ellipse","cx":100,"cy":100,"rx":10,"ry":10,"rot":0}';
  outline jsonb := '[{"x":0,"y":0},{"x":1000,"y":0},{"x":1000,"y":1200},{"x":0,"y":1200}]';
  v3 uuid := tests.site('V3');
  photo text := tests.site('V3') || '/p3.jpg';
begin
  perform tests.as_owner();
  perform tests.other_site();
  insert into storage.objects (bucket_id, name) values ('wall-photos', photo);
  perform tests.give_site();
  perform tests.as_user('B');

  return next is((select count(*)::int from public.wall_versions where id = v3), 0, 'no ve la pared de otro');
  return next is((select count(*)::int from public.wall_codes where version_id = v3), 0, 'ni su código');
  return next is((select count(*)::int from storage.objects where name = photo), 0, 'ni sus fotos');
  return next throws_ok(format($q$ insert into public.wall_versions (name, site_id) values ('X', %L) $q$, tests.site('S2')), '42501', null, 'no crea paredes en otro');
  return next throws_ok(format($q$ insert into public.holds (panel_id, shape) values (%L, %L) $q$, tests.site('P3'), shape), '42501', null, 'ni presas');
  return next throws_ok(format($q$ insert into public.panel_detections (panel_id) values (%L) $q$, tests.site('P3')), '42501', null, 'ni detecciones');
  return next throws_ok(format($q$ insert into storage.objects (bucket_id, name) values ('wall-photos', %L) $q$, v3 || '/x.jpg'), '42501', null, 'ni fotos');
  return next throws_ok($q$ insert into storage.objects (bucket_id, name) values ('wall-photos', 'suelta.jpg') $q$, '42501', null, 'ni fotos fuera de una pared');

  -- Mudar lo propio a un sitio ajeno, o colgarse de la foto de otro
  return next throws_ok(format($q$ update public.wall_versions set site_id = %L where id = %L $q$, tests.site('S2'), tests.id('V2')), '42501', null, 'no muda su pared a otro sitio');
  return next throws_ok(format($q$ update public.panels set version_id = %L where id = %L $q$, v3, tests.id('P2')), '42501', null, 'ni su panel');
  return next throws_ok(format($q$ update public.holds set panel_id = %L where id = %L $q$, tests.site('P3'), tests.id('H3')), '42501', null, 'ni su presa');
  return next throws_ok(format($q$ insert into public.panels (version_id, position, name, angle_deg, image_path, width_px, height_px, grid_cols, grid_rows, px_per_step, outline)
    values (%L, 2, 'Robada', 20, %L, 1000, 1200, 10, 12, 100, %L) $q$, tests.id('V2'), photo, outline), '42501', null, 'ni usa en su pared la foto de otra');

  return next throws_ok(format($q$ select public.publish_version(%L) $q$, v3), '42501', null, 'publicar, no');
  return next throws_ok(format($q$ select public.set_version_active(%L, false) $q$, v3), '42501', null, 'quitar, no');
  return next throws_ok(format($q$ select public.rotate_wall_code(%L) $q$, v3), '42501', null, 'cambiar el código, no');
  return next throws_ok(format($q$ select public.wall_deletion_summary(%L) $q$, v3), '42501', null, 'mirar qué se borra, no');
  return next throws_ok(format($q$ select public.delete_wall(%L) $q$, v3), '42501', null, 'borrar, no');
  return next throws_ok(format($q$ select public.delete_problem(%L) $q$, tests.site('PR3')), '42501', null, 'ni un bloque suyo');
  return next throws_ok(format($q$ select public.rename_site(%L, 'X') $q$, tests.site('S2')), '42501', null, 'ni el nombre');
  return next throws_ok(format($q$ select * from public.site_people(%L) $q$, tests.site('S2')), '42501', null, 'ni ve a su gente');
  return next throws_ok(format($q$ select public.remove_from_site(%L, %L) $q$, tests.site('S2'), tests.uid('C')), '42501', null, 'ni la quita');

  -- Lo que solo decide el administrador principal
  return next throws_ok(format($q$ insert into public.site_admins (site_id, user_id) values (%L, %L) $q$, tests.site('S2'), tests.uid('B')), '42501', null, 'no se apunta a otro rocódromo');
  return next throws_ok(format($q$ select public.set_subscription(%L, '{basica,sitio}') $q$, tests.uid('C')), null, null, 'no reparte suscripciones');
  update public.sites set status = 'pendiente' where id = tests.site('S1');
  perform tests.as_owner();
  return next is((select status from public.sites where id = tests.site('S1')), 'aprobado', 'ni toca la aprobación');
end $$;

create function tests.test_390_su_gente() returns setof text language plpgsql as $$
begin
  perform tests.as_owner();
  perform tests.other_site();
  perform tests.give_site();
  delete from public.wall_access where version_id in (tests.id('V1'), tests.id('V2'), tests.site('V3'));
  insert into public.wall_access (version_id, user_id) values
    (tests.id('V1'), tests.uid('C')), (tests.id('V2'), tests.uid('C')), (tests.site('V3'), tests.uid('C')), (tests.site('V3'), tests.uid('A'));
  perform tests.as_user('B');
  return next results_eq(format($q$ select user_id, name, cardinality(walls) from public.site_people(%L) $q$, tests.site('S1')),
    format($q$ values (%L::uuid, 'Carlos', 1) $q$, tests.uid('C')), 'nombre y paredes activas de quien entró en las suyas');
  return next is((select count(*)::int from public.wall_access where user_id = tests.uid('C')), 0, 'la tabla de accesos no la lee');
  perform public.remove_from_site(tests.site('S1'), tests.uid('C'));
  return next is((select count(*)::int from public.site_people(tests.site('S1'))), 0, 'al quitarla desaparece');
  perform tests.as_owner();
  return next is((select count(*)::int from public.wall_access where user_id = tests.uid('C') and version_id = tests.site('V3')), 1, 'y conserva la pared del otro sitio');
end $$;

-- Al perder la suscripción deja de gestionar, y la gente sigue escalando igual
create function tests.test_390_sin_suscripcion() returns setof text language plpgsql as $$
begin
  perform tests.give_site();
  perform tests.give_site(false);
  perform tests.as_user('B');
  return next throws_ok(format($q$ select public.rotate_wall_code(%L) $q$, tests.id('V1')), '42501', null, 'ya no gestiona');
  return next throws_ok(format($q$ insert into public.wall_versions (name, site_id) values ('X', %L) $q$, tests.site('S1')), '42501', null, 'ni crea paredes');
  return next is((select count(*)::int from public.site_admins), 1, 'pero sabe que es suyo');
  perform tests.as_user('C');
  return next is((select count(*)::int from public.site_admins), 0, 'los demás no saben quién lo lleva');
  return next is((select count(*)::int from public.wall_versions where id = tests.id('V1')), 1, 'la pared sigue abierta para todos');
  return next lives_ok(format($q$ insert into public.ascents (problem_id, user_id, stars, grade) values (%L, %L, 3, 10) $q$, tests.id('PR1'), tests.uid('C')), 'y se puede apuntar');
end $$;

create function tests.test_390_publicar_sin_aprobar() returns setof text language plpgsql as $$
begin
  perform tests.as_owner();
  update public.sites set status = 'pendiente' where id = tests.site('S1');
  perform tests.as_user('A');
  return next throws_ok(format($q$ select public.publish_version(%L) $q$, tests.id('V2')), 'P0001', 'Primero hay que aprobar el rocódromo');
end $$;
