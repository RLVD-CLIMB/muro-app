-- Ataques de quien lleva un rocódromo (B, S1) contra el de otro (S2: V3, P3, PR3). Complementa la 390.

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

-- Cambiar o borrar filas ajenas a mano: las reglas no dan error, simplemente no encuentran la fila
create function tests.test_450_filas_ajenas() returns setof text language plpgsql as $$
declare
  v3 uuid := tests.site('V3');
  p3 uuid := tests.site('P3');
  photo text := tests.site('V3') || '/p3.jpg';
  n int;
begin
  perform tests.as_owner();
  perform tests.other_site();
  insert into storage.objects (bucket_id, name) values ('wall-photos', photo);
  insert into public.panel_detections (panel_id, shapes, provider, input_size) values (p3, '[]', 'prueba', 2560);
  insert into public.wall_access (version_id, user_id) values (v3, tests.uid('C')) on conflict do nothing;
  perform tests.give_site();
  perform tests.as_user('B');

  update public.wall_versions set name = 'Robada', is_private = false, ends_on = current_date where id = v3;
  get diagnostics n = row_count;
  return next is(n, 0, 'no cambia la pared');
  update public.wall_versions set site_id = tests.site('S1') where id = v3;
  get diagnostics n = row_count;
  return next is(n, 0, 'ni se la trae a su rocódromo');
  delete from public.wall_versions where id = v3;
  get diagnostics n = row_count;
  return next is(n, 0, 'ni la borra');
  update public.panels set name = 'Robado', version_id = tests.id('V2') where id = p3;
  get diagnostics n = row_count;
  return next is(n, 0, 'ni cambia un panel');
  delete from public.panels where id = p3;
  get diagnostics n = row_count;
  return next is(n, 0, 'ni lo borra');
  update public.holds set panel_id = tests.id('P2') where panel_id = p3;
  get diagnostics n = row_count;
  return next is(n, 0, 'ni se lleva sus presas');
  delete from public.holds where panel_id = p3;
  get diagnostics n = row_count;
  return next is(n, 0, 'ni las borra');
  delete from public.panel_detections where panel_id = p3;
  get diagnostics n = row_count;
  return next is(n, 0, 'ni sus detecciones');
  update public.problems set name = 'Robado' where id = tests.site('PR3');
  get diagnostics n = row_count;
  return next is(n, 0, 'ni cambia un bloque');
  delete from public.problem_holds where problem_id = tests.site('PR3');
  get diagnostics n = row_count;
  return next is(n, 0, 'ni sus presas');
  delete from public.wall_access where version_id = v3;
  get diagnostics n = row_count;
  return next is(n, 0, 'ni echa a su gente');
  update storage.objects set name = tests.id('V2') || '/robada.jpg' where bucket_id = 'wall-photos' and name = photo;
  get diagnostics n = row_count;
  return next is(n, 0, 'ni mueve su foto');

  -- Leer
  return next is((select count(*)::int from public.panels where id = p3), 0, 'no lee sus paneles');
  return next is((select count(*)::int from public.holds where panel_id = p3), 0, 'ni sus presas');
  return next is((select count(*)::int from public.panel_detections where panel_id = p3), 0, 'ni sus detecciones');
  return next is((select count(*)::int from public.problems where id = tests.site('PR3')), 0, 'ni sus bloques');
  return next is((select count(*)::int from public.problem_holds where problem_id = tests.site('PR3')), 0, 'ni las presas de sus bloques');
end $$;

-- «Insertar o cambiar» (upsert) con el identificador de otro: la fila nueva es de su rocódromo, la que cambiaría no
create function tests.test_450_upsert() returns setof text language plpgsql as $$
declare
  v3 uuid := tests.site('V3');
begin
  perform tests.as_owner();
  perform tests.other_site();
  perform tests.give_site();
  perform tests.as_user('B');
  begin
    insert into public.wall_versions (id, name, site_id) values (v3, 'Robada', tests.site('S1'))
      on conflict (id) do update set name = excluded.name, site_id = excluded.site_id;
  exception when others then null;
  end;
  begin
    insert into public.holds (id, panel_id, shape)
      values ('30000000-0000-0000-0000-000000000031', tests.id('P2'), '{"type":"ellipse","cx":1,"cy":1,"rx":1,"ry":1,"rot":0}')
      on conflict (id) do update set panel_id = excluded.panel_id, shape = excluded.shape;
  exception when others then null;
  end;
  perform tests.as_owner();
  return next results_eq(format($q$ select name, site_id from public.wall_versions where id = %L $q$, v3),
    format($q$ values ('Pared ajena', %L::uuid) $q$, tests.site('S2')), 'la pared sigue igual y en su sitio');
  return next is((select panel_id from public.holds where id = '30000000-0000-0000-0000-000000000031'), tests.site('P3'), 'y la presa');
end $$;

-- Llevar un rocódromo no da nada de lo general
create function tests.test_450_lo_general() returns setof text language plpgsql as $$
begin
  perform tests.as_owner();
  perform tests.other_site();
  perform tests.give_site();
  perform tests.as_user('B');
  return next ok(not private.is_admin(), 'no es administrador general');
  return next throws_ok(format($q$ insert into public.wall_access (version_id, user_id) values (%L, %L) $q$, tests.site('V3'), tests.uid('B')), '42501', null, 'no se abre una pared ajena');
  return next throws_ok(format($q$ update public.wall_codes set code = '000000' where version_id = %L $q$, tests.site('V3')), '42501', null, 'ni pone códigos a mano');
  return next throws_ok($q$ select public.rotate_invite_code() $q$, null, null, 'ni cambia el código del grupo');
  return next throws_ok(format($q$ select public.set_admin(%L, true) $q$, tests.uid('B')), '42501', null, 'ni se hace administrador');
  return next throws_ok(format($q$ select public.delete_user(%L) $q$, tests.uid('C')), '42501', null, 'ni borra cuentas');
  return next throws_ok(format($q$ select public.create_site_invite(%L, true) $q$, tests.site('S1')), '42501', null, 'ni invita a otro administrador, tampoco al suyo');
  return next throws_ok($q$ insert into public.sites (name, kind, is_private) values ('X', 'calle', false) $q$, '42501', null, 'ni da de alta rocódromos');
  return next throws_ok($q$ update public.subscriptions set plans = '{basica,sitio}' $q$, '42501', null, 'ni se da suscripciones');
end $$;

-- La carpeta de una foto es el identificador de su pared, así que ese identificador lo pone la base. Cuando un rocódromo borra una pared, sus fotos se quedan en el almacén (quien lo lleva ya no puede
-- borrarlas). Otro administrador que conociera ese identificador crea una pared suya con él y las hace suyas.
create function tests.test_450_identidad_de_una_pared_borrada() returns setof text language plpgsql as $$
declare
  v3 uuid := tests.site('V3');
  photo text := tests.site('V3') || '/p3.jpg';
  w uuid;
begin
  perform tests.as_owner();
  perform tests.other_site();
  insert into storage.objects (bucket_id, name) values ('wall-photos', photo);
  perform tests.give_site();
  perform tests.as_user('A');
  perform public.delete_wall(v3);
  perform tests.as_user('B');
  return next is((select count(*)::int from storage.objects where name = photo), 0, 'de partida no ve la foto');

  begin
    insert into public.wall_versions (id, name, site_id) values (v3, 'Suplanta', tests.site('S1'));
  exception when others then null;
  end;
  return next is((select count(*)::int from public.wall_versions where id = v3), 0, 'no crea una pared con el identificador de otra');
  return next is((select count(*)::int from storage.objects where name = photo), 0, 'ni ve así sus fotos');

  insert into public.wall_versions (name, site_id) values ('Normal', tests.site('S1')) returning id into w;
  return next isnt(w, null, 'crear una pared normal sigue funcionando');
  begin
    update public.wall_versions set id = v3 where id = w;
  exception when others then null;
  end;
  return next is((select count(*)::int from public.wall_versions where id = v3), 0, 'ni se lo pone después a una suya');
  return next is((select count(*)::int from storage.objects where name = photo), 0, 'y sigue sin ver sus fotos');
end $$;
