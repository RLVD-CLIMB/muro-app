-- El administrador principal (A) decide quién lleva un rocódromo. B lo pide; C y B son gente con cuenta.
create function tests.run_site() returns uuid language sql immutable as $$ select '81000000-0000-0000-0000-000000000001'::uuid $$;
create function tests.run_req() returns uuid language sql immutable as $$ select '61000000-0000-0000-0000-000000000001'::uuid $$;
create function tests.run_start(state text default 'aprobado') returns void language plpgsql as $$
begin
  perform tests.as_owner();
  update public.profiles set is_owner = false where is_owner;
  update public.profiles set is_owner = true where id = tests.uid('A');
  insert into public.sites (id, name, kind, status, is_private) values (tests.run_site(), 'Roco', 'rocodromo', state, true);
end $$;
create function tests.run_ask(says boolean default false) returns void language plpgsql as $$
begin
  perform tests.run_start('pendiente');
  insert into public.site_requests (id, site_id, user_id, name, kind, runs_it) values (tests.run_req(), tests.run_site(), tests.uid('B'), 'Roco', 'rocodromo', says);
end $$;
create function tests.run_who() returns text language sql security definer as $$
  select coalesce(string_agg(p.display_name, ',' order by p.display_name), '') from public.site_admins a join public.profiles p on p.id = a.user_id where a.site_id = tests.run_site()
$$;
create function tests.run_plans(who text) returns text[] language sql security definer as $$
  select array(select unnest(plans) from public.subscriptions where user_id = tests.uid(who) order by 1)
$$;
create function tests.run_ids(variadic who text[]) returns uuid[] language sql immutable as $$ select array(select tests.uid(w) from unnest(who) w) $$;

create function tests.test_510_solo_el_principal() returns setof text language plpgsql as $$
begin
  perform tests.run_start();
  perform tests.as_owner();
  insert into public.site_admins (site_id, user_id) values (tests.run_site(), tests.uid('C'));
  update public.subscriptions set plans = '{basica,sitio}' where user_id = tests.uid('C');
  perform tests.as_user('C');
  return next throws_ok($q$ select public.change_site_admins(tests.run_site(), tests.run_ids('B'), '{}') $q$, '42501', null, 'quien ya lo lleva no mete a otros');
  perform tests.as_owner();
  update public.profiles set is_admin = true where id = tests.uid('B');
  perform tests.as_user('B');
  return next throws_ok($q$ select public.change_site_admins(tests.run_site(), tests.run_ids('B'), '{}') $q$, '42501', null, 'otro administrador, tampoco');
  perform tests.as_anon();
  return next throws_ok($q$ select public.change_site_admins(tests.run_site(), tests.run_ids('B'), '{}') $q$, '42501', null, 'ni sin cuenta');
  return next is(tests.run_who(), 'Carlos', 'y nada ha cambiado');
end $$;

create function tests.test_510_varias_personas() returns setof text language plpgsql as $$
begin
  perform tests.run_start();
  perform tests.as_user('A');
  perform public.change_site_admins(tests.run_site(), tests.run_ids('A', 'B', 'C'), '{}', tests.run_ids('B'));
  return next is(tests.run_who(), 'Admin,Bea,Carlos', 'lo llevan los tres');
  return next is(tests.run_plans('B'), '{basica,sitio}', 'a Bea se le activa la suscripción');
  return next is(tests.run_plans('C'), '{basica}', 'a Carlos no, que no se ha dicho');
  perform tests.as_user('B');
  return next ok(private.manages_site(tests.run_site()), 'Bea ya lo gestiona');
  perform tests.as_user('C');
  return next ok(not private.manages_site(tests.run_site()), 'Carlos aún no');
  -- Activársela más tarde, sin cambiar a nadie
  perform tests.as_user('A');
  perform public.change_site_admins(tests.run_site(), '{}', '{}', tests.run_ids('C', 'C'));
  perform tests.as_user('C');
  return next ok(private.manages_site(tests.run_site()), 'con la suscripción, también');
end $$;

create function tests.test_510_pasarselo_a_otra() returns setof text language plpgsql as $$
begin
  perform tests.run_start();
  perform tests.as_user('A');
  perform public.change_site_admins(tests.run_site(), tests.run_ids('B'), '{}', tests.run_ids('B'));
  perform public.change_site_admins(tests.run_site(), tests.run_ids('C'), tests.run_ids('B'), tests.run_ids('C'));
  return next is(tests.run_who(), 'Carlos', 'empieza una y lo deja la otra, a la vez');
  return next is(tests.run_plans('B'), '{basica,sitio}', 'quien lo deja conserva su suscripción');
  perform tests.as_user('B');
  return next ok(not private.manages_site(tests.run_site()), 'pero ya no lo gestiona');
end $$;

create function tests.test_510_lo_que_no_se_puede() returns setof text language plpgsql as $$
begin
  perform tests.run_start();
  perform tests.as_user('A');
  perform public.change_site_admins(tests.run_site(), tests.run_ids('B'), '{}');
  return next throws_ok($q$ select public.change_site_admins(tests.run_site(), '{}', tests.run_ids('B')) $q$, 'P0001', 'Tiene que llevarlo al menos una persona');
  return next is(tests.run_who(), 'Bea', 'y sigue quien estaba');
  return next throws_ok($q$ select public.change_site_admins(tests.run_site(), array[gen_random_uuid()], '{}') $q$, 'P0001', 'Esa persona ya no tiene cuenta');
  return next throws_ok($q$ select public.change_site_admins(tests.run_site(), tests.run_ids('O'), '{}') $q$, 'P0001', 'Esa persona ya no tiene cuenta', 'sin perfil, no');
  perform public.change_site_admins(tests.run_site(), '{}', '{}', tests.run_ids('C'));
  return next is(tests.run_plans('C'), '{basica}', 'la suscripción solo se activa a quien lo lleva');
  perform tests.as_owner();
  update public.sites set status = 'pendiente' where id = tests.run_site();
  perform tests.as_user('A');
  return next throws_ok($q$ select public.change_site_admins(tests.run_site(), tests.run_ids('C'), '{}') $q$, 'P0001', 'Primero hay que aprobar el rocódromo');
end $$;

-- Alguien acepta el enlace mientras la hoja está abierta en el móvil del principal: no se le echa
create function tests.test_510_quien_llega_mientras() returns setof text language plpgsql as $$
begin
  perform tests.run_start();
  perform tests.as_user('A');
  perform public.change_site_admins(tests.run_site(), tests.run_ids('A'), '{}');
  perform tests.as_owner();
  insert into public.site_admins (site_id, user_id) values (tests.run_site(), tests.uid('C'));
  perform tests.as_user('A');
  perform public.change_site_admins(tests.run_site(), tests.run_ids('B'), tests.run_ids('A'));
  return next is(tests.run_who(), 'Bea,Carlos', 'se queda');
end $$;

create function tests.test_510_aprobar_eligiendo() returns setof text language plpgsql as $$
begin
  perform tests.run_ask();
  perform tests.as_user('A');
  return next throws_ok($q$ select public.approve_site_request(tests.run_req(), '{}') $q$, 'P0001', 'Tiene que llevarlo al menos una persona');
  perform public.approve_site_request(tests.run_req(), tests.run_ids('B', 'C'), tests.run_ids('B'));
  return next is(tests.run_who(), 'Bea,Carlos', 'lo llevan los elegidos, y el principal no');
  return next is(tests.run_plans('B'), '{basica,sitio}', 'con la suscripción de quien se ha dicho');
  return next is(tests.run_plans('C'), '{basica}', 'y solo de quien se ha dicho');
  return next is((select state from public.site_requests where id = tests.run_req()), 'aprobado');
end $$;

-- Sin decir quién (versiones de la app que siguen abiertas)
create function tests.test_510_aprobar_sin_elegir() returns setof text language plpgsql as $$
begin
  perform tests.run_ask();
  perform tests.as_user('A');
  perform public.approve_site_request(tests.run_req());
  return next is(tests.run_who(), 'Admin', 'si lo pide alguien sin la suscripción de administrador, le toca al principal');
end $$;
create function tests.test_510_lo_pide_un_administrador() returns setof text language plpgsql as $$
begin
  perform tests.run_ask();
  update public.subscriptions set plans = '{basica,sitio}' where user_id = tests.uid('B');
  perform tests.as_user('A');
  perform public.approve_site_request(tests.run_req());
  return next is(tests.run_who(), 'Bea', 'si ya la tiene, es suyo');
end $$;
create function tests.test_510_un_administrador_que_no_lo_lleva() returns setof text language plpgsql as $$
begin
  perform tests.run_ask();
  update public.subscriptions set plans = '{basica,sitio}' where user_id = tests.uid('B');
  perform tests.as_user('A');
  perform public.set_ask_site_manager(true);
  perform public.approve_site_request(tests.run_req());
  return next is(tests.run_who(), 'Admin', 'salvo que se le pregunte y diga que no lo lleva');
end $$;
create function tests.test_510_dice_que_lo_lleva_sin_la_suscripcion() returns setof text language plpgsql as $$
begin
  perform tests.run_ask(true);
  perform tests.as_user('A');
  perform public.set_ask_site_manager(true);
  perform public.approve_site_request(tests.run_req());
  return next is(tests.run_who(), 'Admin', 'decir que sí no basta: le toca al principal');
end $$;
