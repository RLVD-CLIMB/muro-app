-- Cuentas abiertas (plan Gratis) y visitantes que solo ven una muestra del muro público cercano.

-- ─────────────────────────────────────────── Alta sin código del grupo
create or replace function private.give_basic() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(current_setting('muro.free', true), '') <> 'on' then
    insert into public.subscriptions (user_id, plans) values (new.id, array['basica']) on conflict (user_id) do nothing;
  end if;
  return new;
end $$;

create or replace function private.give_home_access() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(current_setting('muro.free', true), '') <> 'on' then
    insert into public.wall_access (user_id, version_id)
      select new.id, id from public.wall_versions where is_active and site_id = private.home_site()
      on conflict do nothing;
  end if;
  return new;
end $$;

create function public.open_account(name text) returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  result public.profiles;
begin
  if me is null then
    raise exception 'Hace falta iniciar sesión' using errcode = '42501';
  end if;
  select * into result from public.profiles where id = me;
  if found then
    return result;
  end if;
  if not exists (select 1 from auth.users where id = me and email_confirmed_at is not null) then
    raise exception 'Confirma tu email antes de unirte' using errcode = '42501';
  end if;
  -- El primer usuario de una instalación entra con el código: será el administrador
  if not exists (select 1 from public.profiles where not is_generic) then
    raise exception 'Hace falta el código de invitación';
  end if;
  perform set_config('muro.free', 'on', true);
  insert into public.profiles (id, display_name) values (me, btrim(open_account.name)) returning * into result;
  perform set_config('muro.free', '', true);
  return result;
end $$;
revoke all on function public.open_account(text) from public, anon;
grant execute on function public.open_account(text) to authenticated;

-- ─────────────────────────────────────────── Lo que no ve una cuenta Gratis
-- «De dentro» es quien tiene la Básica o alguna pared privada (aunque ya no pague)
create function private.is_insider() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_admin() or private.has_basic()
    or exists (select 1 from public.wall_access where user_id = auth.uid())
$$;
revoke all on function private.is_insider() from public;
grant execute on function private.is_insider() to authenticated;

create policy open_account_limit on public.ascents as restrictive for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_insider()));
create policy open_account_limit on public.profiles as restrictive for select to authenticated
  using (id = (select auth.uid()) or (select private.is_insider())
         or exists (select 1 from public.problems p where p.setter_id = profiles.id and not p.is_draft));

-- ─────────────────────────────────────────── Sin cuenta
create policy no_anon_problems on public.problems as restrictive for select to anon using (false);

-- Como mucho 6 bloques del muro público aprobado más cercano, a menos de 500 m.
-- La posición la dice el navegador, así que esto es una muestra, no un secreto.
create function public.guest_sample(lat double precision, lng double precision) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  site record;
  wall public.wall_versions;
begin
  if lat is null or lng is null or lat not between -90 and 90 or lng not between -180 and 180 then
    return null;
  end if;
  select s.id, s.name, w.id as version_id,
         6371000 * 2 * asin(sqrt(
           power(sin(radians(s.lat - guest_sample.lat) / 2), 2)
           + cos(radians(guest_sample.lat)) * cos(radians(s.lat)) * power(sin(radians(s.lng - guest_sample.lng) / 2), 2))) as metres
    into site
    from public.sites s join public.wall_versions w on w.site_id = s.id and w.is_active
    where not s.is_private and s.status = 'aprobado' and s.lat is not null
    order by metres, w.published_at desc limit 1;
  if site.id is null or site.metres > 500 then
    return null;
  end if;
  select * into wall from public.wall_versions where id = site.version_id;
  return jsonb_build_object(
    'site', site.name,
    'wall', jsonb_build_object(
      'version', to_jsonb(wall),
      'panels', (select coalesce(jsonb_agg(to_jsonb(p) order by p.position), '[]') from public.panels p where p.version_id = wall.id),
      'holds', (select coalesce(jsonb_agg(to_jsonb(h)), '[]') from public.holds h join public.panels p on p.id = h.panel_id where p.version_id = wall.id)
    ),
    'problems', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', b.id, 'name', b.name, 'grade', b.setter_grade, 'setter', b.display_name,
        'roles', (select jsonb_object_agg(ph.hold_id, ph.role) from public.problem_holds ph where ph.problem_id = b.id))), '[]')
      from (select pr.id, pr.name, pr.setter_grade, u.display_name
              from public.problems pr join public.profiles u on u.id = pr.setter_id
              where pr.version_id = wall.id and not pr.is_draft
              order by pr.repeats desc, pr.created_at desc limit 6) b));
end $$;
revoke all on function public.guest_sample(double precision, double precision) from public;
grant execute on function public.guest_sample(double precision, double precision) to anon, authenticated;
