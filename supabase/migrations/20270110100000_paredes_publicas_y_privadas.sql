-- Cada pared es pública o privada (antes lo era el sitio entero): un sitio puede tener de las dos.
-- Las existentes heredan lo que era su sitio; las nuevas nacen privadas hasta que se diga otra cosa.
alter table public.wall_versions add column is_private boolean not null default true;
update public.wall_versions w set is_private = s.is_private from public.sites s where s.id = w.site_id;

-- Sin Básica: solo lectura. Crear bloques, nunca; apuntar, solo en paredes públicas.
create or replace function public.guard_plan() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or private.is_admin() or private.has_basic() then
    return new;
  end if;
  if tg_table_name = 'problems' then
    raise exception 'Hace falta la Básica para crear bloques' using errcode = '42501';
  end if;
  if tg_table_name = 'ascents' then
    if exists (select 1 from public.problems p
                 join public.wall_versions v on v.id = p.version_id
                where p.id = new.problem_id and v.is_private) then
      raise exception 'Hace falta la Básica para apuntar en esta pared' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

-- Se ve: una pared pública de un sitio aprobado, una privada con su código, o siendo admin
create or replace function private.can_see_wall(v uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_admin()
    or exists (select 1 from public.wall_versions w join public.sites s on s.id = w.site_id
                where w.id = v and not w.is_private and s.status = 'aprobado')
    or exists (select 1 from public.wall_access where version_id = v and user_id = auth.uid())
$$;

-- Sin cuenta
create or replace function public.guest_site_wall(site uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.wall_sample((select w.id from public.wall_versions w join public.sites s on s.id = w.site_id
    where w.site_id = guest_site_wall.site and w.is_active and not w.is_private and s.status = 'aprobado'
    order by w.published_at desc limit 1))
$$;

create or replace function public.guest_site_photos() returns table (site uuid, image_path text)
language sql stable security definer set search_path = '' as $$
  select distinct on (s.id) s.id, p.image_path
  from public.sites s
  join public.wall_versions w on w.site_id = s.id and w.is_active and not w.is_private
  join public.panels p on p.version_id = w.id
  where s.status = 'aprobado'
  order by s.id, w.published_at desc, p.position
$$;

-- Bloqueados: tienen paredes privadas activas y ninguna pública
create or replace function public.guest_locked_sites() returns table (id uuid, name text, kind text, lat double precision, lng double precision)
language sql stable security definer set search_path = '' as $$
  select s.id, s.name, s.kind::text, s.lat, s.lng
  from public.sites s
  where s.status = 'aprobado'
    and exists (select 1 from public.wall_versions w where w.site_id = s.id and w.is_active and w.is_private)
    and not exists (select 1 from public.wall_versions w where w.site_id = s.id and w.is_active and not w.is_private)
$$;

create or replace function public.guest_sample(lat double precision, lng double precision) returns jsonb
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
    where not w.is_private and s.status = 'aprobado' and s.lat is not null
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
