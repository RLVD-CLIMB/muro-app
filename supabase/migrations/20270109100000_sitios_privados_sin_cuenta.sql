-- Sin cuenta se ven los sitios privados, bloqueados: solo nombre, tipo y lugar, nunca sus paredes.
create function public.guest_locked_sites() returns table (id uuid, name text, kind text, lat double precision, lng double precision)
language sql stable security definer set search_path = '' as $$
  select s.id, s.name, s.kind::text, s.lat, s.lng
  from public.sites s
  where s.is_private and s.status = 'aprobado'
$$;
revoke all on function public.guest_locked_sites() from public;
grant execute on function public.guest_locked_sites() to anon, authenticated;
