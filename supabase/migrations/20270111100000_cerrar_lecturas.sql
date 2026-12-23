-- Nadie lee lo de una pared que no puede ver.

-- Muestras antiguas para visitantes: la app usa guest_site_wall, y guest_wall enseñaba la pared del grupo aunque fuera privada.
drop function public.guest_wall();
drop function public.guest_sample(double precision, double precision);

-- Ascensiones ajenas: solo de bloques que ves (la política de `problems` decide cuáles).
create policy wall_gate on public.ascents as restrictive for select to authenticated
  using (user_id = (select auth.uid()) or exists (select 1 from public.problems p where p.id = problem_id));

-- Personas: con quien compartes una pared privada, y tu entrenador o tus clientes.
create function private.knows(u uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.wall_access mine join public.wall_access theirs using (version_id)
                 where mine.user_id = auth.uid() and theirs.user_id = u)
      or exists (select 1 from public.coach_clients
                 where (coach_id = auth.uid() and client_id = u) or (client_id = auth.uid() and coach_id = u))
$$;
revoke all on function private.knows(uuid) from public;
grant execute on function private.knows(uuid) to authenticated;

-- Además, quien creó un bloque que ves o lo ha hecho. Un entrenador ve a todos: los busca para invitarlos.
drop policy open_account_limit on public.profiles;
create policy open_account_limit on public.profiles as restrictive for select to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()) or (select private.is_coach()) or private.knows(id)
         or exists (select 1 from public.problems p where p.setter_id = profiles.id and not p.is_draft)
         or exists (select 1 from public.ascents a where a.user_id = profiles.id));
