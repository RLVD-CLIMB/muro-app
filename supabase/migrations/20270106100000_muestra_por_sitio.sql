-- Sin cuenta se elige un sitio público en el mapa y se ve una muestra suya (como mucho 6 bloques).
-- shortcut: si el sitio tiene dos paredes activas se enseña la más reciente; cambiarlo si hace falta enseñar las dos.
create function public.guest_site_wall(site uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.wall_sample((select w.id from public.wall_versions w join public.sites s on s.id = w.site_id
    where w.site_id = guest_site_wall.site and w.is_active and not s.is_private and s.status = 'aprobado'
    order by w.published_at desc limit 1))
$$;
revoke all on function public.guest_site_wall(uuid) from public;
grant execute on function public.guest_site_wall(uuid) to anon, authenticated;
