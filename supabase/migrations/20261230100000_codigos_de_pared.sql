-- Las paredes de sitios privados solo las ve quien ha metido su código. Los muros públicos, cualquiera.
create table public.wall_codes (
  version_id uuid primary key references public.wall_versions (id) on delete cascade,
  code text not null unique check (code ~ '^[0-9]{6}$')
);
alter table public.wall_codes enable row level security;
revoke all on public.wall_codes from anon, authenticated;
grant select on public.wall_codes to authenticated;
create policy wall_codes_admin on public.wall_codes for select to authenticated using (private.is_admin());

create table public.wall_access (
  user_id uuid not null references public.profiles (id) on delete cascade,
  version_id uuid not null references public.wall_versions (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, version_id)
);
create index wall_access_version on public.wall_access (version_id);
alter table public.wall_access enable row level security;
revoke all on public.wall_access from anon, authenticated;
grant select, delete on public.wall_access to authenticated;
create policy wall_access_own on public.wall_access for select to authenticated
  using (user_id = (select auth.uid()) or private.is_admin());
create policy wall_access_leave on public.wall_access for delete to authenticated
  using (user_id = (select auth.uid()) or private.is_admin());

create function private.new_wall_code() returns text
language plpgsql security definer set search_path = '' as $$
declare c text;
begin
  loop
    c := lpad((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint % 1000000)::text, 6, '0');
    exit when not exists (select 1 from public.wall_codes where code = c);
  end loop;
  return c;
end $$;
revoke all on function private.new_wall_code() from public;

create function private.give_wall_code() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.wall_codes (version_id, code) values (new.id, private.new_wall_code()) on conflict (version_id) do nothing;
  return new;
end $$;
revoke all on function private.give_wall_code() from public;
create trigger give_wall_code after insert or update of published_at on public.wall_versions
  for each row when (new.published_at is not null) execute function private.give_wall_code();

do $$ declare v uuid; begin
  for v in select id from public.wall_versions where published_at is not null loop
    insert into public.wall_codes (version_id, code) values (v, private.new_wall_code());
  end loop;
end $$;

-- Quien ya estaba sigue viendo las paredes que veía
insert into public.wall_access (user_id, version_id)
  select p.id, v.id from public.profiles p cross join public.wall_versions v
  where not p.is_generic and v.published_at is not null;

-- El código del grupo da acceso a las paredes activas del sitio del grupo
create function private.give_home_access() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.wall_access (user_id, version_id)
    select new.id, id from public.wall_versions where is_active and site_id = private.home_site()
    on conflict do nothing;
  return new;
end $$;
revoke all on function private.give_home_access() from public;
create trigger give_home_access after insert on public.profiles
  for each row when (not new.is_generic) execute function private.give_home_access();

create function private.can_see_wall(v uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_admin()
    or exists (select 1 from public.wall_versions w join public.sites s on s.id = w.site_id
                where w.id = v and not s.is_private and s.status = 'aprobado')
    or exists (select 1 from public.wall_access where version_id = v and user_id = auth.uid())
$$;
revoke all on function private.can_see_wall(uuid) from public;
grant execute on function private.can_see_wall(uuid) to anon, authenticated;

-- Restrictivas: se suman a las que ya había, no las sustituyen
create policy wall_gate on public.wall_versions as restrictive for select to anon, authenticated
  using (private.can_see_wall(id));
create policy wall_gate on public.panels as restrictive for select to anon, authenticated
  using (private.can_see_wall(version_id));
create policy wall_gate on public.holds as restrictive for select to anon, authenticated
  using (exists (select 1 from public.panels p where p.id = panel_id));
create policy wall_gate on public.problems as restrictive for select to anon, authenticated
  using (private.can_see_wall(version_id));
create policy wall_gate_write on public.problems as restrictive for insert to authenticated
  with check (private.can_see_wall(version_id));
create policy wall_gate on public.problem_holds as restrictive for select to anon, authenticated
  using (exists (select 1 from public.problems p where p.id = problem_id));
create policy wall_gate_write on public.ascents as restrictive for insert to authenticated
  with check (exists (select 1 from public.problems p where p.id = problem_id));

-- Meter el código de una pared. Con los mismos topes de intentos que la invitación.
create function public.redeem_wall_code(code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  wall uuid;
begin
  if not exists (select 1 from public.profiles where id = me) then
    raise exception 'Hace falta iniciar sesión' using errcode = '42501';
  end if;
  if not (private.is_admin() or private.has_basic()) then
    raise exception 'Hace falta la Básica para entrar en una pared privada' using errcode = '42501';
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
revoke all on function public.redeem_wall_code(text) from public, anon;
grant execute on function public.redeem_wall_code(text) to authenticated;

-- Código nuevo: quien ya entró sigue dentro
create function public.rotate_wall_code(v uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare c text := private.new_wall_code();
begin
  if not private.is_admin() then
    raise exception 'Solo el admin puede cambiar el código' using errcode = '42501';
  end if;
  update public.wall_codes set code = c where version_id = v;
  if not found then
    raise exception 'Esa pared no tiene código';
  end if;
  return c;
end $$;
revoke all on function public.rotate_wall_code(uuid) from public, anon;
grant execute on function public.rotate_wall_code(uuid) to authenticated;
