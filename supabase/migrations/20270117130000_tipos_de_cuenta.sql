-- Lo que puede cada uno depende solo de su cuenta: la gratuita entra en una pared privada con su código y apunta;
-- crear bloques y salir en Comunidad piden la Básica. El código de una pared nunca la da.

-- Igual que antes, sin pedir la Básica
create or replace function public.redeem_wall_code(code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  wall uuid;
begin
  if not exists (select 1 from public.profiles where id = me) then
    raise exception 'Hace falta iniciar sesión' using errcode = '42501';
  end if;
  if private.user_invite_limited(me) or private.invite_rate_limited() then
    raise exception 'Demasiados intentos, prueba más tarde';
  end if;
  select c.version_id into wall from public.wall_codes c
    where c.code = regexp_replace(coalesce(redeem_wall_code.code, ''), '\D', '', 'g');
  if wall is null then
    perform private.register_failed_attempt();
    perform private.register_user_failure(me);
    return null;
  end if;
  insert into public.wall_access (user_id, version_id) values (me, wall) on conflict do nothing;
  return (select jsonb_build_object('wall_id', w.id, 'wall', w.name, 'site_id', s.id, 'site', s.name)
            from public.wall_versions w join public.sites s on s.id = w.site_id where w.id = wall);
end $$;

-- Apuntar no pide la Básica: basta con ver la pared (`wall_gate_write`)
drop trigger guard_plan on public.ascents;
create or replace function public.guard_plan() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or private.is_admin() or private.has_basic() then
    return new;
  end if;
  raise exception 'Hace falta la Básica para crear bloques' using errcode = '42501';
end $$;

-- Con el código de una pared se ve quién ha hecho sus bloques, no lo que hace la gente en las demás
create or replace function private.is_insider() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_admin() or private.has_basic()
$$;
drop policy open_account_limit on public.ascents;
create policy open_account_limit on public.ascents as restrictive for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_insider())
         or exists (select 1 from public.problems p join public.wall_access w on w.version_id = p.version_id
                     where p.id = problem_id and w.user_id = (select auth.uid())));

-- Campo calculado: esta ascensión no cuenta en Comunidad, porque su dueño no tiene la Básica o ha elegido no salir.
create function public.unranked(a public.ascents) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.hide_ranking or not (p.is_admin or private.has_basic(p.id))
                     from public.profiles p where p.id = a.user_id), true)
$$;
revoke all on function public.unranked(public.ascents) from public, anon;
grant execute on function public.unranked(public.ascents) to authenticated;
