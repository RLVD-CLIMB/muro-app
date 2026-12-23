-- Invitar a quien lleva un rocódromo. A es el administrador principal; O tiene cuenta y no perfil; C ya escala.
create function tests.inv_site() returns uuid language sql immutable as $$ select '80000000-0000-0000-0000-000000000001'::uuid $$;
create function tests.inv_start() returns void language plpgsql as $$
begin
  perform tests.as_owner();
  update public.profiles set is_owner = false where is_owner;
  update public.profiles set is_owner = true where id = tests.uid('A');
  update public.group_settings set require_code = true;
  insert into public.sites (id, name, kind, status, is_private) values (tests.inv_site(), 'Roco', 'rocodromo', 'aprobado', true);
end $$;
create function tests.inv_make(with_plan boolean default true) returns text language plpgsql as $$
declare t text;
begin
  perform tests.as_user('A');
  t := public.create_site_invite(tests.inv_site(), with_plan);
  perform tests.as_owner();
  return t;
end $$;
create function tests.plans_of(who text) returns text[] language sql security definer as $$
  select array(select unnest(plans) from public.subscriptions where user_id = tests.uid(who) order by 1)
$$;

create function tests.test_410_quien_invita() returns setof text language plpgsql as $$
declare t text;
begin
  perform tests.inv_start();
  t := tests.inv_make();
  return next ok(length(t) = 64, 'el enlace es largo y al azar');
  return next is((select count(*)::int from public.site_invites where token_hash = convert_to(t, 'UTF8')), 0, 'el enlace no se guarda tal cual');
  perform tests.as_user('B');
  return next throws_ok($q$ select public.create_site_invite(tests.inv_site(), true) $q$, '42501', null, 'un miembro no invita');
  return next throws_ok($q$ select * from public.site_invites $q$, '42501', null, 'ni ve los enlaces');
  perform tests.as_anon();
  return next throws_ok($q$ select public.accept_site_invite('x', 'X') $q$, '42501', null, 'sin cuenta no se acepta');
  perform tests.as_owner();
  update public.profiles set is_admin = true where id = tests.uid('B');
  insert into public.site_admins values (tests.inv_site(), tests.uid('C'));
  update public.subscriptions set plans = '{basica,sitio}' where user_id = tests.uid('C');
  perform tests.as_user('B');
  return next throws_ok($q$ select public.create_site_invite(tests.inv_site(), true) $q$, '42501', null, 'otro administrador tampoco');
  perform tests.as_user('C');
  return next throws_ok($q$ select public.create_site_invite(tests.inv_site(), true) $q$, '42501', null, 'ni quien ya lo lleva');
  return next throws_ok($q$ select public.remove_site_admin(tests.inv_site(), tests.uid('C')) $q$, '42501', null, 'ni quita a nadie');
  perform tests.as_owner();
  update public.sites set status = 'pendiente' where id = tests.inv_site();
  perform tests.as_user('A');
  return next throws_ok($q$ select public.create_site_invite(tests.inv_site(), true) $q$, 'P0001', 'Primero hay que aprobar el rocódromo');
end $$;

create function tests.test_410_cuenta_nueva() returns setof text language plpgsql as $$
declare t text; code text;
begin
  perform tests.inv_start();
  t := tests.inv_make();
  select invite_code into code from public.group_settings;
  update auth.users set email_confirmed_at = null where id = tests.uid('O');
  perform tests.as_user('O');
  return next throws_ok(format('select public.accept_site_invite(%L, %L)', t, 'Olga'), '42501', 'Confirma tu email antes de aceptar');
  perform tests.as_owner();
  update auth.users set email_confirmed_at = now() where id = tests.uid('O');
  perform tests.as_user('O');
  return next is(public.accept_site_invite(t, ' Olga '), jsonb_build_object('site', tests.inv_site(), 'active', true), 'entra sin código y ya lo lleva');
  return next is(public.accept_site_invite(t, 'Olga'), jsonb_build_object('site', tests.inv_site(), 'active', true), 'abrirlo otra vez no falla');
  perform tests.as_owner();
  return next results_eq($q$ select display_name, is_admin, is_owner from public.profiles where id = tests.uid('O') $q$, $q$ values ('Olga', false, false) $q$, 'es una persona más, no administradora general');
  return next is(tests.plans_of('O'), '{basica,sitio}', 'con la Básica y su suscripción');
  return next is((select count(*)::int from public.wall_access where user_id = tests.uid('O')), 0, 'no se le abre ninguna pared');
  return next is((select invite_code from public.group_settings), code, 'el código de invitación no se gasta');
  perform tests.as_user('C');
  return next throws_ok(format('select public.accept_site_invite(%L)', t), 'P0001', 'Este enlace ya no vale. Pide otro a quien te lo mandó', 'otro no lo puede usar');
end $$;

create function tests.test_410_con_cuenta() returns setof text language plpgsql as $$
declare t text;
begin
  perform tests.inv_start();
  update public.subscriptions set plans = '{basica,entrenamiento}' where user_id = tests.uid('C');
  t := tests.inv_make(false);
  perform tests.as_user('C');
  return next is(public.accept_site_invite(t) -> 'active', 'false'::jsonb, 'sin la suscripción, aún no lo gestiona');
  return next is(tests.plans_of('C'), '{basica,entrenamiento}', 'y sus planes siguen igual');
  t := tests.inv_make(true);
  perform tests.as_user('C');
  return next is(public.accept_site_invite(t) -> 'active', 'true'::jsonb, 'con ella, sí');
  return next is(tests.plans_of('C'), '{basica,entrenamiento,sitio}', 'se suma a lo que tenía');
  perform tests.as_owner();
  return next is((select display_name from public.profiles where id = tests.uid('C')), 'Carlos', 'su nombre no cambia');
  perform tests.as_user('A');
  perform public.remove_site_admin(tests.inv_site(), tests.uid('C'));
  perform tests.as_owner();
  return next is((select count(*)::int from public.site_admins where site_id = tests.inv_site()), 0, 'el principal lo quita');
  return next is(tests.plans_of('C'), '{basica,entrenamiento,sitio}', 'sin tocar su suscripción');
  perform tests.as_user('C');
  return next is(public.accept_site_invite(t) -> 'active', 'false'::jsonb, 'su enlace gastado no se lo devuelve');
end $$;

create function tests.test_410_no_valen() returns setof text language plpgsql as $$
declare t text;
begin
  perform tests.inv_start();
  t := tests.inv_make();
  update public.site_invites set expires_at = now() - interval '1 minute';
  perform tests.as_user('C');
  return next throws_ok(format('select public.accept_site_invite(%L)', t), 'P0001', null, 'caducado');
  return next throws_ok($q$ select public.accept_site_invite('inventado') $q$, 'P0001', null, 'inventado');
  return next throws_ok($q$ select public.accept_site_invite(null) $q$, 'P0001', null, 'vacío');
  t := tests.inv_make();
  update public.sites set status = 'pendiente' where id = tests.inv_site();
  perform tests.as_user('C');
  return next throws_ok(format('select public.accept_site_invite(%L)', t), 'P0001', null, 'de un sitio que ya no está aprobado');
end $$;
