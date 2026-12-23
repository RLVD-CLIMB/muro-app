-- De los demás se lee quién son y qué papel tienen; no si llevan una contraseña provisional, su permiso de datos,
-- sus retos ni el nivel que han indicado. Cada uno lee su perfil entero con my_profile().
create function public.my_profile() returns setof public.profiles
language sql stable security definer set search_path = '' as $$
  select * from public.profiles where id = auth.uid()
$$;
revoke all on function public.my_profile() from public, anon;
grant execute on function public.my_profile() to authenticated;

-- El nivel, solo para quien entrena a esa persona
create function public.client_levels() returns table (id uuid, climb_level text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.climb_level from public.profiles p where private.coaches(p.id) and p.climb_level is not null
$$;
revoke all on function public.client_levels() from public, anon;
grant execute on function public.client_levels() to authenticated;

revoke select on public.profiles from authenticated;
grant select (id, display_name, first_name, last_name, nickname, created_at, hide_ranking,
              is_admin, is_owner, is_coach, is_self_coached, is_generic) on public.profiles to authenticated;
