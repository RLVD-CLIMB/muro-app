-- Invitar a la app, elegir cuenta y pedir llevar un rocódromo. A es el principal; B invita, pide o lleva; C mira.
-- O, E y D no tienen perfil: son quienes llegan.
create function tests.app_site() returns uuid language sql immutable as $$ select '82000000-0000-0000-0000-000000000001'::uuid $$;
create function tests.app_other() returns uuid language sql immutable as $$ select '82000000-0000-0000-0000-000000000002'::uuid $$;
create function tests.app_bad() returns text language sql immutable as $$ select 'Este enlace ya no vale. Pide otro a quien te lo mandó'::text $$;
create function tests.app_start(pay boolean default false, code boolean default true) returns void language plpgsql as $$
begin
  perform tests.as_owner();
  update public.profiles set is_owner = false where is_owner;
  update public.profiles set is_owner = true where id = tests.uid('A');
  update public.group_settings set paid_accounts = pay, require_code = code;
  -- La pared del grupo: la activa de su sitio
  if not exists (select 1 from public.wall_versions where is_active and site_id = private.home_site()) then
    perform set_config('muro.publishing', 'on', true);
    insert into public.wall_versions (name, is_active, published_at, site_id) values ('Casa', true, now(), private.home_site());
    perform set_config('muro.publishing', '', true);
  end if;
end $$;
-- Dos sitios aprobados con pared publicada, y C con la Básica
create function tests.app_sites(pay boolean default false) returns void language plpgsql as $$
begin
  perform tests.app_start(pay);
  insert into public.sites (id, name, kind, status, is_private) values
    (tests.app_site(), 'Roco', 'rocodromo', 'aprobado', true), (tests.app_other(), 'Otro', 'rocodromo', 'aprobado', true);
  perform set_config('muro.publishing', 'on', true);
  insert into public.wall_versions (name, is_active, published_at, site_id) values
    ('Uno', true, now(), tests.app_site()), ('Dos', true, now(), tests.app_other());
  perform set_config('muro.publishing', '', true);
end $$;
create function tests.app_manager(who text, s uuid) returns void language plpgsql as $$
begin
  perform tests.as_owner();
  insert into public.site_admins (site_id, user_id) values (s, tests.uid(who));
  update public.subscriptions set plans = '{basica,sitio}' where user_id = tests.uid(who);
end $$;
create function tests.app_new(who text, confirmed boolean default true) returns void language plpgsql as $$
begin
  perform tests.as_owner();
  insert into auth.users (id, email, email_confirmed_at) values (tests.uid(who), who || '2@test.invalid', case when confirmed then now() end)
    on conflict (id) do update set email_confirmed_at = excluded.email_confirmed_at;
end $$;
-- El que haya ahora: cada alta lo gasta
create function tests.app_code() returns text language sql security definer as $$ select invite_code from public.group_settings where id = 1 $$;
create function tests.app_plans(who text) returns text language sql security definer as $$
  select coalesce((select array_to_string(array(select unnest(plans) order by 1), ',') from public.subscriptions where user_id = tests.uid(who)), '-')
$$;
create function tests.app_asked(who text) returns text language sql security definer as $$
  select coalesce(string_agg(plan, ',' order by plan), '') from public.plan_requests where user_id = tests.uid(who)
$$;
create function tests.app_walls(who text) returns int language sql security definer as $$
  select count(*)::int from public.wall_access where user_id = tests.uid(who)
$$;
create function tests.app_choose(who text) returns boolean language sql security definer as $$
  select choose_plan from public.profiles where id = tests.uid(who)
$$;
create function tests.app_state(who text) returns text language sql security definer as $$
  select coalesce(string_agg(state, ',' order by state), '') from public.manage_requests where user_id = tests.uid(who)
$$;
create function tests.app_req(who text) returns uuid language sql security definer as $$
  select id from public.manage_requests where user_id = tests.uid(who) and state = 'pendiente' limit 1
$$;

create function tests.test_530_quien_invita() returns setof text language plpgsql as $$
declare t text;
begin
  perform tests.app_start();
  perform tests.as_anon();
  return next throws_ok($q$ select public.create_app_invite() $q$, '42501', null, 'sin cuenta no se invita');
  perform tests.as_user('O');
  return next throws_ok($q$ select public.create_app_invite() $q$, '42501', null, 'sin perfil, tampoco');
  perform tests.as_user('A');
  t := public.create_app_invite();
  return next is(length(t), 64, 'el principal, sí');
  return next throws_ok($q$ select * from public.app_invites $q$, '42501', null, 'la tabla no se lee');
  perform tests.as_anon();
  return next is(public.app_invite_from(t), 'Admin', 'sin cuenta se ve quién invita');
  return next is(public.app_invite_from('inventado'), null, 'inventado, nada');
  return next is(public.app_invite_from(null), null, 'vacío, nada');
  return next throws_ok(format('select public.accept_app_invite(%L, %L)', t, 'X'), '42501', null, 'sin cuenta no se acepta');
  perform tests.as_owner();
  return next ok(not exists (select 1 from public.app_invites where token_hash = convert_to(t, 'UTF8')), 'se guarda la huella');
  perform tests.as_user('B');
  t := public.create_app_invite();
  return next is(public.app_invite_from(t), 'Bea', 'con «Pedir código», cualquiera con perfil');
  perform tests.app_new('O');
  perform tests.as_user('O');
  return next is((public.accept_app_invite(t, 'Olga', tests.app_code())).display_name, 'Olga', 'y se entra con su enlace');
  return next is(tests.app_walls('O'), 0, 'sin ninguna pared');
end $$;

create function tests.test_530_topes() returns setof text language plpgsql as $$
begin
  perform tests.app_start(false, false);
  perform tests.as_user('B');
  perform public.create_app_invite() from generate_series(1, 20);
  return next throws_ok($q$ select public.create_app_invite() $q$, 'P0001', null, '20 al día');
  perform tests.as_user('A');
  return next lives_ok($q$ select public.create_app_invite() from generate_series(1, 100) $q$, 'el principal, 100');
  return next throws_ok($q$ select public.create_app_invite() $q$, 'P0001', null, 'y ni una más');
  perform tests.as_owner();
  update public.app_invites set created_at = now() - interval '8 days', expires_at = now() - interval '1 day' where created_by = tests.uid('B');
  perform tests.as_user('B');
  perform public.create_app_invite();
  perform tests.as_owner();
  return next is((select count(*)::int from public.app_invites where created_by = tests.uid('B')), 1, 'los caducados se borran');
end $$;

create function tests.test_530_entrar_por_el_principal() returns setof text language plpgsql as $$
declare t text;
begin
  perform tests.app_start();
  perform tests.app_new('O', false);
  perform tests.app_new('D');
  perform tests.as_user('A');
  t := public.create_app_invite();
  perform tests.as_user('B');
  return next is((public.accept_app_invite(t, 'Otra')).display_name, 'Bea', 'quien ya tiene perfil no gasta el enlace');
  perform tests.as_user('O');
  return next throws_ok(format('select public.accept_app_invite(%L, %L)', t, 'Olga'), '42501', null, 'sin confirmar el email, no');
  perform tests.app_new('O');
  perform tests.as_user('O');
  return next is((public.accept_app_invite(t, ' Olga ', tests.app_code())).display_name, 'Olga', 'entra con el enlace y el código');
  return next is((public.accept_app_invite(t, 'Olga')).display_name, 'Olga', 'repetirlo no falla');
  return next is(tests.app_plans('O'), 'basica', 'con la Básica');
  return next is(tests.app_walls('O'), 0, 'la invitación a la app no abre ninguna pared');
  return next is(tests.app_choose('O'), false, 'sin preguntar nada');
  perform tests.as_user('D');
  return next throws_ok(format('select public.accept_app_invite(%L, %L)', t, 'Dani'), 'P0001', tests.app_bad(), 'un enlace es para una persona');
  return next throws_ok($q$ select public.accept_app_invite('inventado', 'Dani') $q$, 'P0001', tests.app_bad(), 'inventado');
  perform tests.as_user('A');
  t := public.create_app_invite();
  perform tests.as_owner();
  update public.app_invites set expires_at = now() - interval '1 minute' where used_at is null;
  perform tests.as_anon();
  return next is(public.app_invite_from(t), null, 'caducado no se ve');
  perform tests.as_user('D');
  return next throws_ok(format('select public.accept_app_invite(%L, %L)', t, 'Dani'), 'P0001', tests.app_bad(), 'ni se usa');
end $$;

create function tests.test_530_entrar_por_otra_persona() returns setof text language plpgsql as $$
declare t text;
begin
  perform tests.app_start(true, false);
  perform tests.app_new('O');
  perform tests.as_user('B');
  t := public.create_app_invite();
  perform tests.as_user('O');
  return next is((public.accept_app_invite(t, 'Olga')).choose_plan, true, 'con el cobro encendido se le pregunta');
  return next is(tests.app_walls('O'), 0, 'sin ninguna pared');
  return next is(tests.app_plans('O'), '-', 'y sin plan');
  return next is((select choose_plan from public.my_profile()), true, 'sale en su perfil');
  return next throws_ok($q$ update public.profiles set choose_plan = false where id = auth.uid() $q$, '42501', null, 'no lo cambia a mano');
  return next throws_ok($q$ select choose_plan from public.profiles $q$, '42501', null, 'ni lee el de otros');
  -- Borrar la cuenta de cada parte
  perform tests.as_user('B');
  perform public.delete_my_account();
  perform tests.as_owner();
  return next is((select count(*)::int from public.app_invites where created_by = tests.uid('B')), 0, 'se va con quien invitó');
  return next is((select count(*)::int from public.profiles where id = tests.uid('O')), 1, 'quien entró sigue');
end $$;

create function tests.test_530_invitar_a_un_rocodromo() returns setof text language plpgsql as $$
declare t text; t2 text;
begin
  perform tests.app_sites();
  perform tests.app_manager('B', tests.app_site());
  -- Una segunda pared montada y otra ya desmontada
  perform set_config('muro.publishing', 'on', true);
  insert into public.wall_versions (name, is_active, published_at, site_id) values
    ('Uno bis', true, now(), tests.app_site()), ('Vieja', false, now(), tests.app_site());
  perform set_config('muro.publishing', '', true);
  perform tests.app_new('O');
  perform tests.app_new('D');
  perform tests.as_user('C');
  return next is((select count(*)::int from public.invite_sites()), 0, 'quien no lleva ninguno no puede elegir');
  return next throws_ok(format('select public.create_app_invite(%L)', tests.app_site()), '42501', null, 'ni pedirlo a mano');
  perform tests.as_user('A');
  return next is((select count(*)::int from public.invite_sites() where id in (tests.app_site(), tests.app_other())), 2, 'el principal elige entre todos');
  return next lives_ok(format('select public.create_app_invite(%L)', tests.app_other()), 'y puede invitar a cualquiera');
  perform tests.as_user('B');
  return next is((select string_agg(name, ',') from public.invite_sites()), 'Roco', 'quien lleva uno, solo el suyo');
  return next throws_ok(format('select public.create_app_invite(%L)', tests.app_other()), '42501', null, 'no al de otro');
  t := public.create_app_invite(tests.app_site());
  perform tests.as_anon();
  return next is(public.app_invite_info(t), jsonb_build_object('from', 'Bea', 'site_id', tests.app_site(), 'site', 'Roco'), 'sin cuenta se ve quién y a dónde');
  return next is(public.app_invite_info('inventado'), null, 'inventado, nada');
  return next throws_ok($q$ select * from public.invite_sites() $q$, '42501', null, 'sin cuenta no se listan');
  perform tests.as_user('O');
  perform public.accept_app_invite(t, 'Olga', tests.app_code());
  return next is(tests.app_walls('O'), 2, 'al crear la cuenta, las paredes montadas y no la desmontada');
  perform public.accept_app_invite(t, 'Olga');
  return next is(tests.app_walls('O'), 2, 'repetirlo no falla');
  perform tests.as_user('D');
  return next throws_ok(format('select public.accept_app_invite(%L, %L)', t, 'Dani'), 'P0001', tests.app_bad(), 'es para una persona');
  -- Quien ya tenía cuenta
  perform tests.as_user('C');
  return next throws_ok(format('select public.accept_app_invite(%L, %L)', t, 'C'), 'P0001', tests.app_bad(), 'con cuenta, uno gastado tampoco');
  perform tests.as_user('B');
  t2 := public.create_app_invite(tests.app_site());
  perform tests.as_user('O');
  perform public.accept_app_invite(t2, 'Olga');
  perform tests.as_user('C');
  perform public.accept_app_invite(t2, 'C');
  perform tests.as_owner();
  return next is((select count(*)::int from public.wall_access a join public.wall_versions w on w.id = a.version_id
                   where a.user_id = tests.uid('C') and w.site_id = tests.app_site()), 2, 'quien ya entraba no lo gasta; quien ya tenía cuenta entra');
  -- Deja de llevarlo: sus enlaces mueren
  perform tests.as_user('B');
  t := public.create_app_invite(tests.app_site());
  t2 := public.create_app_invite();
  perform tests.as_owner();
  delete from public.site_admins where user_id = tests.uid('B');
  perform tests.as_anon();
  return next is(public.app_invite_info(t), null, 'si deja de llevarlo, el enlace ya no vale');
  return next is(public.app_invite_info(t2) ->> 'from', 'Bea', 'el de la app, sí');
  perform tests.as_user('D');
  return next throws_ok(format('select public.accept_app_invite(%L, %L)', t, 'Dani'), 'P0001', tests.app_bad(), 'ni se usa');
end $$;

create function tests.test_530_borrar_a_quien_entro() returns setof text language plpgsql as $$
declare t text;
begin
  perform tests.app_start(false, false);
  perform tests.app_new('O');
  perform tests.app_new('D');
  perform tests.as_user('B');
  t := public.create_app_invite();
  perform tests.as_user('O');
  perform public.accept_app_invite(t, 'Olga');
  return next is(tests.app_plans('O'), 'basica', 'cobro apagado: la Básica');
  perform public.delete_my_account();
  perform tests.as_user('D');
  return next throws_ok(format('select public.accept_app_invite(%L, %L)', t, 'Dani'), 'P0001', tests.app_bad(), 'el enlace gastado no revive');
end $$;

create function tests.test_530_plan_al_crear_la_cuenta() returns setof text language plpgsql as $$
begin
  perform tests.app_start(false, false);
  perform tests.app_new('O');
  perform tests.app_new('D');
  perform tests.as_user('O');
  return next is((public.open_account('Olga')).choose_plan, false, 'apagado no se pregunta');
  return next is(tests.app_plans('O'), 'basica', 'y sin código entra con la Básica');
  return next throws_ok($q$ select public.choose_plan(null) $q$, '42501', null, 'no hay nada que elegir');
  perform tests.app_start(true, false);
  perform tests.as_user('D');
  return next is((public.join_group('123456', 'Dani')).choose_plan, true, 'encendido, también con el código del grupo');
  return next is(tests.app_plans('D'), '-', 'sin plan');
  return next is(tests.app_walls('D'), 1, 'pero con la pared');
  -- El principal le activa un plan antes de que elija
  perform tests.as_user('A');
  perform public.set_subscription(tests.uid('D'), '{basica}');
  return next is(tests.app_choose('D'), false, 'ya no se le pregunta');
end $$;

create function tests.test_530_elegir() returns setof text language plpgsql as $$
begin
  perform tests.app_sites(true);
  update public.group_settings set require_code = false;
  perform tests.app_new('O');
  perform tests.app_new('D');
  perform tests.app_new('E');
  perform tests.as_anon();
  return next throws_ok($q$ select public.choose_plan(null) $q$, '42501', null, 'sin cuenta, no');
  perform tests.as_user('O');
  return next throws_ok($q$ select public.choose_plan(null) $q$, '42501', null, 'sin perfil, no');
  perform public.open_account('Olga');
  return next throws_ok($q$ select public.choose_plan('oro') $q$, '23514', null, 'ni un plan inventado');
  perform tests.app_start(false, false);
  perform tests.as_user('O');
  return next throws_ok($q$ select public.choose_plan(null) $q$, '42501', null, 'con el cobro apagado, no');
  perform tests.app_start(true, false);
  perform tests.as_user('O');
  perform public.choose_plan('entrenador');
  return next is(tests.app_asked('O'), 'basica,entrenador', 'queda pedido');
  return next is(tests.app_plans('O'), '-', 'y entra con la gratuita');
  return next is(tests.app_choose('O'), false, 'elegido');
  return next throws_ok($q$ select public.choose_plan('sitio') $q$, '42501', null, 'una sola vez');
  perform tests.as_user('D');
  perform public.open_account('Dani');
  perform public.choose_plan('sitio', tests.app_site());
  return next is(tests.app_asked('D'), 'basica,sitio', 'administrador: pedido');
  return next is(tests.app_state('D'), 'pendiente', 'y la petición del sitio');
  perform tests.as_user('E');
  perform public.open_account('Eva');
  perform public.choose_plan(null);
  return next is(tests.app_asked('E'), '', 'gratuita no pide nada');
  return next is(tests.app_choose('E'), false, 'y no vuelve a salir');
end $$;

-- «No está en la lista»: puede pedir el rocódromo aún sin la Básica
create function tests.test_530_mi_sitio_no_esta() returns setof text language plpgsql as $$
declare
  r constant uuid := '62000000-0000-0000-0000-000000000001';
  photo text := tests.uid('O') || '/' || r || '/70000000-0000-0000-0000-000000000001.jpg';
  ask text := format('select public.request_site(%L, %L, %L, 43.3, -2.9, array[%L])', r, 'Nuevo', 'rocodromo', photo);
begin
  perform tests.app_start(true, false);
  perform tests.app_new('O');
  perform tests.as_user('O');
  perform public.open_account('Olga');
  return next throws_ok(format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'site-requests', photo), '42501', null, 'la gratuita no sube fotos');
  perform public.choose_plan('sitio');
  return next is(tests.app_asked('O'), 'basica,sitio', 'queda pedido');
  return next is((select count(*)::int from public.manage_requests), 0, 'sin petición de sitio');
  return next lives_ok(format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'site-requests', photo), 'sube la foto');
  return next lives_ok(ask, 'y pide el rocódromo');
  perform tests.app_start(false, false);
  delete from public.site_requests where id = r;
  perform tests.as_user('O');
  return next throws_ok(ask, 'P0001', 'Para pedir rocódromos hace falta la Básica', 'con el cobro apagado no cuenta lo pedido');
end $$;

create function tests.test_530_pedir_llevarlo() returns setof text language plpgsql as $$
declare id uuid;
begin
  perform tests.app_sites(true);
  perform tests.as_anon();
  return next ok(public.paid_accounts(), 'sin cuenta se sabe si hay que elegir');
  return next throws_ok($q$ select public.request_site_management(tests.app_site()) $q$, '42501', null, 'sin cuenta, no');
  return next throws_ok($q$ select count(*) from public.manage_requests $q$, '42501', null, 'ni se leen');
  return next throws_ok($q$ select public.managed_site_ids() $q$, '42501', null, 'ni quién tiene administrador');
  perform tests.as_user('O');
  return next throws_ok($q$ select public.request_site_management(tests.app_site()) $q$, '42501', null, 'sin perfil, no');
  perform tests.as_user('C');
  id := public.request_site_management(tests.app_site());
  return next is(public.request_site_management(tests.app_site()), id, 'una pendiente por persona y sitio');
  return next is((select count(*)::int from public.manage_requests), 1, 've la suya');
  return next throws_ok($q$ insert into public.manage_requests (user_id, site_id) values (auth.uid(), tests.app_other()) $q$, '42501', null, 'no se escribe a mano');
  return next throws_ok($q$ update public.manage_requests set state = 'aceptada' $q$, '42501', null, 'ni se acepta a mano');
  return next throws_ok($q$ select public.answer_manage_request(tests.app_req('C'), true) $q$, '42501', null, 'nadie se acepta a sí mismo');
  return next throws_ok($q$ select public.request_site_management(gen_random_uuid()) $q$, 'P0001', null, 'un sitio inventado, no');
  perform tests.as_user('B');
  return next throws_ok($q$ select public.withdraw_manage_request(tests.app_req('C')) $q$, '42501', null, 'otra persona no la retira');
  return next throws_ok($q$ select public.seen_manage_request(tests.app_req('C')) $q$, '42501', null, 'ni la da por vista');
  perform tests.app_manager('B', tests.app_other());
  perform tests.as_user('B');
  return next is((select count(*)::int from public.manage_requests), 0, 'quien lleva otro sitio no la ve');
  return next throws_ok($q$ select public.answer_manage_request(tests.app_req('C'), true) $q$, '42501', null, 'ni la contesta');
  return next throws_ok($q$ select public.answer_manage_request(tests.app_req('C'), false) $q$, '42501', null, 'ni la rechaza');
  return next throws_ok($q$ select public.answer_manage_request(gen_random_uuid(), true) $q$, '42501', null, 'una inventada, igual');
  return next is(tests.app_state('C'), 'pendiente', 'sigue igual');
  return next is(tests.app_plans('C'), 'basica', 'sin plan nuevo');
  perform tests.as_user('C');
  perform public.withdraw_manage_request(id);
  return next is(tests.app_state('C'), '', 'quien la pidió la retira');
end $$;

create function tests.test_530_tope_de_peticiones() returns setof text language plpgsql as $$
begin
  perform tests.app_sites(true);
  insert into public.sites (id, name, kind, status, is_private)
    select ('83000000-0000-0000-0000-0000000000' || lpad(n::text, 2, '0'))::uuid, 'S' || n, 'calle', 'aprobado', false from generate_series(1, 20) n;
  insert into public.manage_requests (user_id, site_id) select tests.uid('C'), s.id from public.sites s where s.id::text like '83000000%';
  perform tests.as_user('C');
  return next throws_ok($q$ select public.request_site_management(tests.app_site()) $q$, 'P0001', null, '20 como mucho');
end $$;

create function tests.test_530_quien_no_contesta() returns setof text language plpgsql as $$
declare id uuid;
begin
  perform tests.app_sites();
  perform tests.as_user('C');
  return next throws_ok($q$ select public.request_site_management(tests.app_site()) $q$, 'P0001', 'Ahora no se puede pedir', 'con el cobro apagado, no');
  perform tests.as_owner();
  update public.group_settings g set paid_accounts = true where g.id = 1;
  update public.profiles set is_admin = true where profiles.id = tests.uid('B');
  perform tests.as_user('C');
  id := public.request_site_management(tests.app_site());
  perform tests.as_user('B');
  return next is((select count(*)::int from public.manage_requests), 0, 'un administrador general que no lo lleva ni la ve');
  return next throws_ok(format('select public.answer_manage_request(%L, true)', id), '42501', null, 'ni la contesta');
  perform tests.as_owner();
  insert into public.site_admins (site_id, user_id) values (tests.app_site(), tests.uid('B'));
  perform tests.as_user('B');
  return next ok(tests.app_site() in (select public.managed_site_ids()), 'si lo lleva, el sitio ya tiene administrador');
  perform public.answer_manage_request(id, false);
  perform tests.as_user('C');
  for i in 1..19 loop
    id := public.request_site_management(tests.app_site());
    perform tests.as_user('B');
    perform public.answer_manage_request(id, false);
    perform tests.as_user('C');
  end loop;
  return next throws_ok($q$ select public.request_site_management(tests.app_site()) $q$, 'P0001', null, 'tras un no, tampoco se insiste sin límite');
end $$;

create function tests.test_530_acepta_quien_lo_lleva() returns setof text language plpgsql as $$
declare id uuid;
begin
  perform tests.app_sites(true);
  perform tests.app_manager('B', tests.app_site());
  perform tests.as_user('C');
  id := public.request_site_management(tests.app_site());
  return next throws_ok(format('select public.seen_manage_request(%L)', id), '42501', null, 'sin respuesta no hay nada que ver');
  perform tests.as_user('B');
  return next is((select count(*)::int from public.manage_requests), 1, 'la ve');
  return next is((select display_name from public.profiles where profiles.id = tests.uid('C')), 'Carlos', 'y ve quién es');
  return next throws_ok(format('select public.answer_manage_request(%L, null)', id), 'P0001', null, 'sí o no');
  perform public.answer_manage_request(id, true);
  return next is(tests.app_state('C'), 'aceptada');
  return next is(tests.app_plans('C'), 'basica,sitio', 'con las dos suscripciones');
  return next throws_ok(format('select public.answer_manage_request(%L, false)', id), 'P0001', null, 'solo se contesta una vez');
  perform tests.as_user('C');
  return next ok(private.manages_site(tests.app_site()), 'ya lo lleva');
  return next ok(not private.manages_site(tests.app_other()), 'solo ese');
  perform public.seen_manage_request(id);
  return next ok((select seen_at is not null from public.manage_requests), 'respuesta vista');
  return next throws_ok($q$ select public.request_site_management(tests.app_site()) $q$, 'P0001', null, 'si ya lo lleva, no la pide');
  return next throws_ok(format('select public.withdraw_manage_request(%L)', id), '42501', null, 'ni retira una contestada');
end $$;

create function tests.test_530_acepta_el_principal_y_borrados() returns setof text language plpgsql as $$
begin
  perform tests.app_sites(true);
  delete from public.subscriptions where user_id = tests.uid('C');
  insert into public.plan_requests (user_id, plan) values (tests.uid('C'), 'basica'), (tests.uid('C'), 'sitio');
  perform tests.as_user('C');
  perform public.request_site_management(tests.app_site());
  perform public.request_site_management(tests.app_other());
  perform tests.as_user('A');
  perform public.answer_manage_request((select id from public.manage_requests where site_id = tests.app_other()), false);
  return next is(tests.app_plans('C'), '-', 'rechazar no activa nada');
  perform public.answer_manage_request(tests.app_req('C'), true);
  return next is(tests.app_plans('C'), 'basica,sitio', 'aceptar, sí');
  return next is(tests.app_asked('C'), '', 'y deja de estar pedido');
  perform tests.as_owner();
  update public.manage_requests set decided_by = tests.uid('B');
  perform tests.as_user('B');
  perform public.delete_my_account();
  perform tests.as_owner();
  return next is((select count(*)::int from public.manage_requests where decided_by is null), 2, 'borrar a quien contestó deja la petición');
  perform tests.as_user('C');
  perform public.delete_my_account();
  return next is(tests.app_state('C'), '', 'y se va con quien la pidió');
end $$;

create function tests.test_530_sitios_con_administrador() returns setof text language plpgsql as $$
begin
  perform tests.app_sites(true);
  perform tests.app_manager('A', tests.app_site());
  perform tests.as_user('C');
  return next is((select count(*)::int from public.managed_site_ids() s where s in (tests.app_site(), tests.app_other())), 0, 'el principal no cuenta');
  perform tests.app_manager('B', tests.app_other());
  perform tests.as_user('C');
  return next is(array(select s from public.managed_site_ids() s where s in (tests.app_site(), tests.app_other())), array[tests.app_other()], 'el que tiene otro administrador');
  perform tests.as_owner();
  update public.subscriptions set plans = '{basica}' where user_id = tests.uid('B');
  perform tests.as_user('C');
  return next is((select count(*)::int from public.managed_site_ids() s where s = tests.app_other()), 0, 'sin la suscripción no está activo');
end $$;
