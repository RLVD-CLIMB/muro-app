-- Los sitios favoritos son de cada persona.
create function tests.test_35_sitios_favoritos() returns setof text language plpgsql as $$
begin
  perform tests.as_user('A');
  insert into public.favorite_sites (site_id) values ('50000000-0000-0000-0000-000000000001');
  return next is((select count(*) from public.favorite_sites), 1::bigint, 'se marca un sitio');
  return next throws_ok($q$insert into public.favorite_sites (site_id) values ('50000000-0000-0000-0000-000000000001')$q$, '23505', null, 'no se repite');
  perform tests.as_user('B');
  return next is((select count(*) from public.favorite_sites), 0::bigint, 'otra persona no ve los de A');
  return next throws_ok($q$insert into public.favorite_sites (user_id, site_id) values (tests.uid('A'), '50000000-0000-0000-0000-000000000001')$q$, '42501', null, 'ni marca en nombre de A');
  perform tests.as_user('A');
  delete from public.favorite_sites;
  return next is((select count(*) from public.favorite_sites), 0::bigint, 'se quita');
  perform tests.as_anon();
  return next throws_ok($q$select count(*) from public.favorite_sites$q$, '42501', null, 'sin cuenta, nada');
end $$;
