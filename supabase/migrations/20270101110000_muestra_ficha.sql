-- Sin cuenta, la pantalla del bloque es la de siempre: hace falta el bloque entero, no solo nombre y grado.
create or replace function private.wall_sample(version uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  wall public.wall_versions;
  site_name text;
begin
  select * into wall from public.wall_versions where id = version;
  if wall.id is null then
    return null;
  end if;
  select s.name into site_name from public.sites s where s.id = wall.site_id;
  return jsonb_build_object(
    'site', site_name,
    'wall', jsonb_build_object(
      'version', to_jsonb(wall),
      'panels', (select coalesce(jsonb_agg(to_jsonb(p) order by p.position), '[]') from public.panels p where p.version_id = wall.id),
      'holds', (select coalesce(jsonb_agg(to_jsonb(h)), '[]') from public.holds h join public.panels p on p.id = h.panel_id where p.version_id = wall.id)
    ),
    'problems', (select coalesce(jsonb_agg(to_jsonb(b) || jsonb_build_object(
        'roles', (select jsonb_object_agg(ph.hold_id, ph.role) from public.problem_holds ph where ph.problem_id = b.id))), '[]')
      from (select pr.*, u.display_name as "setterName"
              from public.problems pr join public.profiles u on u.id = pr.setter_id
              where pr.version_id = wall.id and not pr.is_draft
              order by pr.repeats desc, pr.created_at desc limit 6) b));
end $$;
