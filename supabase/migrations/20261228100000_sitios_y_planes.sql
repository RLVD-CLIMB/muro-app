-- Sitios y planes por persona. No hay precios ni cobro: un plan solo dice qué puede hacer cada cual.
create table public.sites (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60 and private.clean_line(name)),
  kind text not null check (kind in ('rocodromo', 'calle')),
  is_private boolean not null,
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  status text not null default 'pendiente' check (status in ('pendiente', 'aprobado')),
  created_at timestamptz not null default now(),
  check ((lat is null) = (lng is null))
);
alter table public.sites enable row level security;
revoke all on public.sites from anon, authenticated;
grant select on public.sites to anon, authenticated;
create policy sites_select on public.sites for select to anon, authenticated
  using (status = 'aprobado' or private.is_admin());

-- El sitio del grupo; el nombre se cambia desde la app
insert into public.sites (name, kind, is_private, status) values ('Rocódromo del grupo', 'rocodromo', true, 'aprobado');

-- El sitio más antiguo: donde caen las paredes mientras la app no pregunte en cuál
create function private.home_site() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.sites order by created_at, id limit 1
$$;
revoke all on function private.home_site() from public;
grant execute on function private.home_site() to anon, authenticated;

alter table public.wall_versions add column site_id uuid not null default private.home_site() references public.sites (id);
create index wall_versions_site on public.wall_versions (site_id);

create table public.subscriptions (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  plans text[] not null default '{}' check (plans <@ array['basica', 'entrenamiento', 'entrenador', 'sitio']),
  updated_at timestamptz not null default now()
);
alter table public.subscriptions enable row level security;
revoke all on public.subscriptions from anon, authenticated;
grant select on public.subscriptions to authenticated;
create policy subscriptions_select on public.subscriptions for select to authenticated
  using (user_id = (select auth.uid()) or private.is_admin());

insert into public.subscriptions (user_id, plans) select id, array['basica'] from public.profiles where not is_generic;

-- Quien entra en el grupo tiene la Básica
create function private.give_basic() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.subscriptions (user_id, plans) values (new.id, array['basica']) on conflict (user_id) do nothing;
  return new;
end $$;
revoke all on function private.give_basic() from public;
create trigger give_basic after insert on public.profiles
  for each row when (not new.is_generic) execute function private.give_basic();

-- Cualquier plan incluye la Básica
create function private.has_basic(u uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.subscriptions where user_id = u and cardinality(plans) > 0)
$$;
create function private.has_plan(p text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.subscriptions where user_id = auth.uid() and p = any (plans))
$$;
revoke all on function private.has_basic(uuid), private.has_plan(text) from public;
grant execute on function private.has_basic(uuid), private.has_plan(text) to authenticated;

-- Sin Básica: solo lectura. Crear bloques, nunca; apuntar, solo en sitios públicos.
create function public.guard_plan() returns trigger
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
                 join public.sites s on s.id = v.site_id
                where p.id = new.problem_id and s.is_private) then
      raise exception 'Hace falta la Básica para apuntar en esta pared' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
revoke all on function public.guard_plan() from public, anon, authenticated;
create trigger guard_plan before insert on public.problems for each row execute function public.guard_plan();
create trigger guard_plan before insert on public.ascents for each row execute function public.guard_plan();

-- Solo el administrador principal dice qué plan tiene cada uno
create function public.set_subscription(u uuid, new_plans text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles where id = (select auth.uid()) and is_owner) then
    raise exception 'Solo el administrador principal asigna suscripciones' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where id = u and not is_generic) then
    raise exception 'Ese usuario no existe';
  end if;
  insert into public.subscriptions (user_id, plans)
    values (u, array(select distinct unnest(new_plans)))
    on conflict (user_id) do update set plans = excluded.plans, updated_at = now();
end $$;
revoke all on function public.set_subscription(uuid, text[]) from public, anon;
grant execute on function public.set_subscription(uuid, text[]) to authenticated;

-- En una instalación nueva, estas tablas nacen con permisos para visitantes que en la real ya no tienen
revoke all on public.badge_defs, public.grade_points, public.panel_detections from anon;
