-- Ayudas y datos de partida comunes a todas las pruebas pgTAP.
-- scripts/test-db.mjs lo antepone a cada *.test.sql dentro de la misma transacción
-- (que termina en ROLLBACK), así que no deja nada en la base.
create extension if not exists pgtap with schema extensions;
create schema tests;

-- Usuarios de prueba
--   A = admin, B y C = miembros, O = usuario con sesión pero sin unirse al grupo
create function tests.uid(who text) returns uuid language sql immutable as $$
  select (case who
    when 'A' then '00000000-0000-0000-0000-0000000000a1'
    when 'B' then '00000000-0000-0000-0000-0000000000b1'
    when 'C' then '00000000-0000-0000-0000-0000000000c1'
    when 'O' then '00000000-0000-0000-0000-0000000000d1'
    when 'E' then '00000000-0000-0000-0000-0000000000e1'
    when 'D' then '00000000-0000-0000-0000-0000000000f1'  -- solo lo crea 200-entrenamientos
  end)::uuid
$$;

-- Ids fijos de los datos de prueba
create function tests.id(what text) returns uuid language sql immutable as $$
  select (case what
    when 'V1' then '10000000-0000-0000-0000-000000000001'  -- versión activa
    when 'V2' then '10000000-0000-0000-0000-000000000002'  -- versión en borrador
    when 'P1' then '20000000-0000-0000-0000-000000000001'  -- panel de V1
    when 'P2' then '20000000-0000-0000-0000-000000000002'  -- panel de V2
    when 'H1' then '30000000-0000-0000-0000-000000000001'  -- presa de P1
    when 'H2' then '30000000-0000-0000-0000-000000000002'  -- presa de P1
    when 'H3' then '30000000-0000-0000-0000-000000000003'  -- presa de P2
    when 'PR1' then '40000000-0000-0000-0000-000000000001' -- bloque de B en V1
  end)::uuid
$$;

-- Actuar como un usuario de la app (rol authenticated con su auth.uid())
create function tests.as_user(who text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', tests.uid(who), 'role', 'authenticated')::text, true);
  set local role authenticated;
end $$;

-- Actuar como visitante sin sesión
create function tests.as_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  set local role anon;
end $$;

create function tests.as_owner() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
end $$;

-- Datos de partida, antes de cada prueba (pgTAP ejecuta setup* antes de cada test*)
create function tests.setup_fixture() returns setof text language plpgsql as $$
declare
  shape jsonb := '{"type":"ellipse","cx":100,"cy":100,"rx":10,"ry":10,"rot":0}';
  outline jsonb := '[{"x":0,"y":0},{"x":1000,"y":0},{"x":1000,"y":1200},{"x":0,"y":1200}]';
begin
  perform tests.as_owner();
  insert into auth.users (id, email, email_confirmed_at) values
    (tests.uid('A'), 'a@test.invalid', now()), (tests.uid('B'), 'b@test.invalid', now()),
    (tests.uid('C'), 'c@test.invalid', now()), (tests.uid('O'), 'o@test.invalid', now()),
    (tests.uid('E'), 'e@test.invalid', now());
  insert into public.profiles (id, display_name, is_admin) values
    (tests.uid('A'), 'Admin', true), (tests.uid('B'), 'Bea', false), (tests.uid('C'), 'Carlos', false);
  update public.group_settings set invite_code = '123456', failed_attempts = 0, attempts_window_start = null;

  -- Crear la versión activa directamente (solo permitido durante una publicación)
  perform set_config('muro.publishing', 'on', true);
  update public.wall_versions set is_active = false where is_active;
  -- Las paredes de prueba, en un muro público: así las demás pruebas no dependen de códigos (eso es la 260)
  insert into public.sites (id, name, kind, is_private, status)
    values ('50000000-0000-0000-0000-000000000001', 'Muro de pruebas', 'calle', false, 'aprobado');
  insert into public.wall_versions (id, name, is_active, published_at, site_id, is_private)
    values (tests.id('V1'), 'Muro noviembre', true, now(), '50000000-0000-0000-0000-000000000001', false);
  perform set_config('muro.publishing', '', true);
  insert into public.wall_versions (id, name, site_id, is_private) values (tests.id('V2'), 'Muro mayo', '50000000-0000-0000-0000-000000000001', false);

  insert into public.panels (id, version_id, position, name, angle_deg, image_path, width_px, height_px,
                             grid_cols, grid_rows, px_per_step, outline)
  values
    (tests.id('P1'), tests.id('V1'), 1, 'Frontal', 30, 'v1/p1.jpg', 1000, 1200, 10, 12, 100, outline),
    (tests.id('P2'), tests.id('V2'), 1, 'Frontal', 30, 'v2/p2.jpg', 1000, 1200, 10, 12, 100, outline);
  insert into public.holds (id, panel_id, shape) values
    (tests.id('H1'), tests.id('P1'), shape),
    (tests.id('H2'), tests.id('P1'), shape),
    (tests.id('H3'), tests.id('P2'), shape);
  insert into public.problems (id, version_id, setter_id, name, setter_grade)
    values (tests.id('PR1'), tests.id('V1'), tests.uid('B'), 'Primero', 10);
  insert into public.problem_holds (problem_id, hold_id, role) values
    (tests.id('PR1'), tests.id('H1'), 'start'),
    (tests.id('PR1'), tests.id('H2'), 'top');
end $$;
