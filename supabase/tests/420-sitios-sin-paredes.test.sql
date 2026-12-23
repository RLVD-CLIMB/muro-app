-- Un rocódromo aprobado que aún no ha publicado ninguna pared no sale en el mapa: solo lo ven quien lo lleva y el administrador.
create function tests.test_420_sitio_sin_paredes() returns setof text language plpgsql as $$
declare
  s uuid := '80000000-0000-0000-0000-000000000020';
  w uuid := '80000000-0000-0000-0000-000000000021';
begin
  perform tests.as_owner();
  insert into public.sites (id, name, kind, status, is_private) values (s, 'Roco nuevo', 'rocodromo', 'aprobado', true);
  insert into public.site_admins values (s, tests.uid('C'));
  insert into public.wall_versions (id, name, site_id, is_private) values (w, 'En preparación', s, true);
  perform tests.as_user('B');
  return next is((select count(*)::int from public.sites where id = s), 0, 'los demás no lo ven');
  perform tests.as_anon();
  return next is((select count(*)::int from public.sites where id = s), 0, 'sin cuenta tampoco');
  perform tests.as_user('C');
  return next is((select count(*)::int from public.sites where id = s), 1, 'quien lo lleva sí, también sin la suscripción');
  perform tests.as_user('A');
  return next is((select count(*)::int from public.sites where id = s), 1, 'y el administrador');
  perform tests.as_owner();
  perform set_config('muro.publishing', 'on', true);
  update public.wall_versions set published_at = now(), is_active = true where id = w;
  perform set_config('muro.publishing', '', true);
  perform tests.as_user('B');
  return next is((select count(*)::int from public.sites where id = s), 1, 'con una pared publicada ya sale, aunque sea privada');
  perform tests.as_owner();
  perform set_config('muro.publishing', 'on', true);
  update public.wall_versions set is_active = false where id = w;
  perform set_config('muro.publishing', '', true);
  perform tests.as_user('B');
  return next is((select count(*)::int from public.sites where id = s), 1, 'y se queda aunque la desactiven un tiempo');
end $$;
