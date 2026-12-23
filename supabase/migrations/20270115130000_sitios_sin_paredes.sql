-- Un sitio aprobado sale para todos cuando tiene alguna pared publicada. Hasta entonces lo ven solo
-- quien lo lleva (aunque le falte la suscripción) y el administrador.
create function private.site_has_wall(s uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.wall_versions w where w.site_id = s and w.published_at is not null)
$$;
create function private.is_site_admin(s uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.site_admins a where a.site_id = s and a.user_id = auth.uid())
$$;
revoke all on function private.site_has_wall(uuid), private.is_site_admin(uuid) from public;
grant execute on function private.site_has_wall(uuid), private.is_site_admin(uuid) to anon, authenticated;

alter policy sites_select on public.sites
  using ((status = 'aprobado' and (private.site_has_wall(id) or private.is_site_admin(id))) or (select private.is_admin()));
