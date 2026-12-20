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
