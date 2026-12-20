-- La muestra de un sitio para quien no tiene cuenta: solo si es público.
create function tests.test_33_muestra_por_sitio() returns setof text language plpgsql as $$
declare got jsonb;
begin
  perform tests.as_anon();
  got := public.guest_site_wall('50000000-0000-0000-0000-000000000001');
  return next is(got ->> 'site', 'Muro de pruebas', 'un sitio público enseña su muestra');
  return next ok(jsonb_array_length(got -> 'problems') <= 6, 'con como mucho 6 bloques');
  return next is(public.guest_site_wall(gen_random_uuid()), null, 'un sitio que no existe no da nada');
  perform tests.as_owner();
  update public.sites set is_private = true where id = '50000000-0000-0000-0000-000000000001';
  perform tests.as_anon();
  return next is(public.guest_site_wall('50000000-0000-0000-0000-000000000001'), null, 'uno privado, tampoco');
end $$;

-- Las fotos del mapa: solo de sitios públicos con pared activa.
create function tests.test_34_fotos_por_sitio() returns setof text language plpgsql as $$
begin
  perform tests.as_anon();
  return next is((select count(*) from public.guest_site_photos() where site = '50000000-0000-0000-0000-000000000001'), 1::bigint, 'un sitio público da una foto');
  perform tests.as_owner();
  update public.sites set is_private = true where id = '50000000-0000-0000-0000-000000000001';
  perform tests.as_anon();
  return next is((select count(*) from public.guest_site_photos() where site = '50000000-0000-0000-0000-000000000001'), 0::bigint, 'uno privado, ninguna');
end $$;

-- Los privados salen bloqueados para quien no tiene cuenta: sin enseñar nada de sus paredes.
create function tests.test_36_sitios_privados_sin_cuenta() returns setof text language plpgsql as $$
begin
  perform tests.as_anon();
  return next is((select count(*) from public.guest_locked_sites() where id = '50000000-0000-0000-0000-000000000001'), 0::bigint, 'un sitio público no sale entre los bloqueados');
  perform tests.as_owner();
  update public.sites set is_private = true where id = '50000000-0000-0000-0000-000000000001';
  perform tests.as_anon();
  return next is((select count(*) from public.guest_locked_sites() where id = '50000000-0000-0000-0000-000000000001'), 1::bigint, 'uno privado sale bloqueado');
  return next is(public.guest_site_wall('50000000-0000-0000-0000-000000000001'), null, 'y su muestra sigue cerrada');
end $$;
