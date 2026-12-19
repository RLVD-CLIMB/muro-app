-- Varias paredes activas, renombrar y revisión de sitios nuevos.
create function tests.test_250_varias_paredes() returns setof text language plpgsql as $$
declare
  pid uuid;
begin
  perform tests.as_owner();
  update public.profiles set is_owner = false where is_owner;
  update public.profiles set is_owner = true where id = tests.uid('A');
  update public.profiles set is_admin = true where id = tests.uid('C');

  insert into public.holds (id, panel_id, shape)
    select '30000000-0000-0000-0000-000000000004', panel_id, shape from public.holds where id = tests.id('H3');

  perform tests.as_user('A');
  return next lives_ok(format($q$ select public.publish_version(%L, true) $q$, tests.id('V2')), 'publica otra pared sin apagar la anterior');
  return next is((select count(*)::int from public.wall_versions where id in (tests.id('V1'), tests.id('V2')) and is_active), 2, 'las dos activas');
  return next lives_ok(format($q$ update public.wall_versions set name = 'Plafón' where id = %L $q$, tests.id('V1')), 'se renombra una pared activa');

  perform tests.as_user('B');
  pid := public.save_problem(null, 'En la segunda', 10::smallint, '', 'free',
    jsonb_build_array(jsonb_build_object('hold_id', tests.id('H3'), 'role', 'start'), jsonb_build_object('hold_id', '30000000-0000-0000-0000-000000000004', 'role', 'top')));
  return next is((select version_id from public.problems where id = pid), tests.id('V2'), 'el bloque es de la pared de sus presas');
  return next throws_ok($q$ insert into public.sites (name, kind, is_private) values ('Colado', 'calle', false) $q$, '42501', null, 'un miembro no crea sitios');
  return next throws_ok($q$ insert into public.site_groups (name) values ('Colado') $q$, '42501', null, 'ni grupos');

  perform tests.as_user('C');
  insert into public.sites (name, kind, is_private, status) values ('Parque', 'calle', false, 'aprobado');
  return next is((select status from public.sites where name = 'Parque'), 'pendiente', 'lo de un admin espera revisión');
  return next throws_ok($q$ update public.sites set status = 'aprobado' where name = 'Parque' $q$, '42501', null, 'y no lo aprueba él');

  perform tests.as_anon();
  return next is((select count(*)::int from public.sites where name = 'Parque'), 0, 'un visitante no ve sitios sin aprobar');
  perform tests.as_user('A');
  return next lives_ok($q$ update public.sites set status = 'aprobado' where name = 'Parque' $q$, 'el principal lo aprueba');
end $$;
