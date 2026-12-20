-- Sin cuenta, cada sitio público enseña una foto de su pared en el mapa: la primera hoja de su pared activa.
create function public.guest_site_photos() returns table (site uuid, image_path text)
language sql stable security definer set search_path = '' as $$
  select distinct on (s.id) s.id, p.image_path
  from public.sites s
  join public.wall_versions w on w.site_id = s.id and w.is_active
  join public.panels p on p.version_id = w.id
  where not s.is_private and s.status = 'aprobado'
  order by s.id, w.published_at desc, p.position
$$;
revoke all on function public.guest_site_photos() from public;
grant execute on function public.guest_site_photos() to anon, authenticated;
