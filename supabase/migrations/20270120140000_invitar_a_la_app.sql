-- Invitar a la app desde el Perfil, elegir cuenta con el cobro encendido y pedir llevar un rocódromo.

-- ─────────────────────────────────────────── Plan al crear la cuenta
-- Cobro apagado: toda cuenta nueva tiene la Básica. Encendido: ninguna, y se le pregunta cuál quiere.
-- «muro.free» ya solo decide si se abre la pared del grupo.
alter table public.profiles add column choose_plan boolean not null default false;

create or replace function private.give_basic() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not public.paid_accounts() then
    insert into public.subscriptions (user_id, plans) values (new.id, array['basica']) on conflict (user_id) do nothing;
  end if;
  return new;
end $$;

-- Antes de guardar, para que la fila que devuelve el alta ya lo diga
create function private.ask_plan() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.choose_plan := public.paid_accounts();
  return new;
end $$;
revoke all on function private.ask_plan() from public;
create trigger ask_plan before insert on public.profiles
  for each row when (not new.is_generic) execute function private.ask_plan();

-- Igual que antes, y quien ya recibe un plan (invitación de sitio, el principal) no tiene nada que elegir
create or replace function private.plan_granted() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.plan_requests r
   where r.user_id = new.user_id and (r.plan = any (new.plans) or (r.plan = 'basica' and cardinality(new.plans) > 0));
  update public.profiles p set choose_plan = false
   where p.id = new.user_id and p.choose_plan and cardinality(new.plans) > 0;
  return null;
end $$;

-- El alta lo pregunta antes de tener cuenta, como code_required(); solo dice sí o no
grant execute on function public.paid_accounts() to anon;

-- ─────────────────────────────────────────── Enlaces para invitar: una persona, 7 días. Solo se guarda la huella
create table public.app_invites (
  id uuid primary key default gen_random_uuid(),
  token_hash bytea not null unique,
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  used_by uuid references public.profiles (id) on delete set null,
  used_at timestamptz
);
create index app_invites_created_by on public.app_invites (created_by);
create index app_invites_used_by on public.app_invites (used_by);
alter table public.app_invites enable row level security;
revoke all on public.app_invites from anon, authenticated;

-- Sin usar, sin caducar y de alguien que aún puede invitar
create function private.invite_alive(i public.app_invites) returns boolean
language sql stable security definer set search_path = '' as $$
  select i.used_at is null and i.expires_at >= now()
     and (not public.code_required() or exists (select 1 from public.profiles p where p.id = i.created_by and p.is_owner))
$$;
revoke all on function private.invite_alive(public.app_invites) from public;

create function public.create_app_invite() returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not private.is_owner() and (not private.is_member() or public.code_required()) then
    raise exception 'Ahora no puedes invitar' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('app_invite:' || me, 0));
  delete from public.app_invites i where i.created_by = me and i.used_at is null and i.expires_at < now();
  if (select count(*) from public.app_invites i where i.created_by = me and i.created_at > now() - interval '1 day')
     >= (case when private.is_owner() then 100 else 20 end) then
    raise exception 'Has creado muchos enlaces hoy. Sigue mañana';
  end if;
  insert into public.app_invites (token_hash, created_by) values (private.invite_hash(token), me);
  return token;
end $$;

create function public.app_invite_from(token text) returns text
language sql stable security definer set search_path = '' as $$
  select p.display_name from public.app_invites i join public.profiles p on p.id = i.created_by
   where i.token_hash = private.invite_hash(coalesce(app_invite_from.token, '')) and private.invite_alive(i)
$$;

create function public.accept_app_invite(token text, name text) returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  inv public.app_invites;
  result public.profiles;
begin
  if me is null then
    raise exception 'Hace falta iniciar sesión' using errcode = '42501';
  end if;
  select * into result from public.profiles where id = me;
  if found then
    return result;
  end if;
  if not exists (select 1 from auth.users where id = me and email_confirmed_at is not null) then
    raise exception 'Confirma tu email antes de unirte' using errcode = '42501';
  end if;
  -- Bloquear la fila: dos personas no pueden usar el mismo enlace a la vez
  select * into inv from public.app_invites i
   where i.token_hash = private.invite_hash(coalesce(accept_app_invite.token, '')) for update;
  -- La misma persona en dos envíos a la vez
  select * into result from public.profiles where id = me;
  if found then
    return result;
  end if;
  if inv.id is null or not private.invite_alive(inv) then
    raise exception 'Este enlace ya no vale. Pide otro a quien te lo mandó';
  end if;
  -- Del principal se entra como con su código; de otra persona, sin ninguna pared
  if not exists (select 1 from public.profiles p where p.id = inv.created_by and p.is_owner) then
    perform set_config('muro.free', 'on', true);
  end if;
  insert into public.profiles (id, display_name) values (me, btrim(accept_app_invite.name)) returning * into result;
  perform set_config('muro.free', '', true);
  update public.app_invites set used_by = me, used_at = now() where id = inv.id;
  return result;
end $$;

revoke all on function public.create_app_invite(), public.app_invite_from(text), public.accept_app_invite(text, text) from public, anon;
grant execute on function public.create_app_invite(), public.accept_app_invite(text, text) to authenticated;
grant execute on function public.app_invite_from(text) to anon, authenticated;

-- ─────────────────────────────────────────── Pedir llevar un rocódromo que ya está
create table public.manage_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  site_id uuid not null references public.sites (id) on delete cascade,
  state text not null default 'pendiente' check (state in ('pendiente', 'aceptada', 'rechazada')),
  created_at timestamptz not null default now(),
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  seen_at timestamptz
);
create unique index manage_requests_one_open on public.manage_requests (user_id, site_id) where state = 'pendiente';
create index manage_requests_user on public.manage_requests (user_id);
create index manage_requests_site on public.manage_requests (site_id);
create index manage_requests_decided_by on public.manage_requests (decided_by);
alter table public.manage_requests enable row level security;

-- Contesta quien lleva ese sitio y puede gestionarlo, o el principal. No vale ser administrador general a secas:
-- aceptar activa una suscripción
create function private.answers_for(s uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_owner() or (private.is_site_admin(s) and private.manages_site(s))
$$;
revoke all on function private.answers_for(uuid) from public;
grant execute on function private.answers_for(uuid) to authenticated;

revoke all on public.manage_requests from anon, authenticated;
grant select on public.manage_requests to authenticated;
create policy manage_requests_read on public.manage_requests for select to authenticated
  using (user_id = (select auth.uid()) or private.answers_for(site_id));

-- Quien lleva el sitio tiene que ver quién lo pide, aunque no compartan nada
create function private.asks_me(u uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.manage_requests m where m.user_id = u and private.answers_for(m.site_id))
$$;
revoke all on function private.asks_me(uuid) from public;
grant execute on function private.asks_me(uuid) to authenticated;
alter policy open_account_limit on public.profiles
  using (id = (select auth.uid()) or (select private.is_admin()) or (select private.is_coach()) or private.knows(id)
         or private.asks_me(id)
         or exists (select 1 from public.problems p where p.setter_id = profiles.id and not p.is_draft)
         or exists (select 1 from public.ascents a where a.user_id = profiles.id));

create function public.request_site_management(s uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  result uuid;
begin
  if not private.is_member() then
    raise exception 'Hace falta tener cuenta' using errcode = '42501';
  end if;
  if not public.paid_accounts() then
    raise exception 'Ahora no se puede pedir';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('manage_request:' || me, 0));
  if not exists (select 1 from public.sites t where t.id = s and t.status = 'aprobado' and private.site_has_wall(t.id)) then
    raise exception 'Ese rocódromo no está';
  end if;
  if private.is_site_admin(s) then
    raise exception 'Ya lo llevas';
  end if;
  select m.id into result from public.manage_requests m where m.user_id = me and m.site_id = s and m.state = 'pendiente';
  if found then
    return result;
  end if;
  if (select count(*) from public.manage_requests m where m.user_id = me and (m.state = 'pendiente' or m.created_at > now() - interval '1 day')) >= 20 then
    raise exception 'Has hecho demasiadas peticiones. Prueba mañana';
  end if;
  insert into public.manage_requests (user_id, site_id) values (me, s) returning id into result;
  return result;
end $$;

create function public.withdraw_manage_request(r uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.manage_requests m where m.id = r and m.user_id = auth.uid() and m.state = 'pendiente';
  if not found then
    raise exception 'No puedes retirar esta petición' using errcode = '42501';
  end if;
end $$;

create function public.answer_manage_request(r uuid, accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare q public.manage_requests;
begin
  select * into q from public.manage_requests m where m.id = r for update;
  -- La misma respuesta si no existe: no se averigua nada probando. Nadie se acepta a sí mismo
  if q.id is null or auth.uid() is null or q.user_id = auth.uid()
     or not private.answers_for(q.site_id) then
    raise exception 'No puedes contestar esta petición' using errcode = '42501';
  end if;
  if q.state <> 'pendiente' then
    raise exception 'Esta petición ya está contestada';
  end if;
  if accept is null then
    raise exception 'Falta la respuesta';
  end if;
  if accept then
    if not exists (select 1 from public.sites t where t.id = q.site_id and t.status = 'aprobado') then
      raise exception 'Ese rocódromo no está';
    end if;
    perform private.add_site_admins(q.site_id, array[q.user_id], array[q.user_id]);
  end if;
  update public.manage_requests m set state = case when accept then 'aceptada' else 'rechazada' end,
    decided_by = auth.uid(), decided_at = now() where m.id = r;
end $$;

create function public.seen_manage_request(r uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.manage_requests m set seen_at = now() where m.id = r and m.user_id = auth.uid() and m.state <> 'pendiente';
  if not found then
    raise exception 'No es tu petición' using errcode = '42501';
  end if;
end $$;

-- Sitios que ya lleva alguien que no es el principal. Sin nombres
create function public.managed_site_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select t.id from public.sites t
   where t.status = 'aprobado' and private.site_has_wall(t.id)
     and exists (select 1 from public.site_admins a
                   join public.profiles p on p.id = a.user_id and not p.is_owner
                  where a.site_id = t.id
                    and (p.is_admin or exists (select 1 from public.subscriptions x where x.user_id = a.user_id and 'sitio' = any (x.plans))))
$$;

revoke all on function public.request_site_management(uuid), public.withdraw_manage_request(uuid),
  public.answer_manage_request(uuid, boolean), public.seen_manage_request(uuid), public.managed_site_ids() from public, anon;
grant execute on function public.request_site_management(uuid), public.withdraw_manage_request(uuid),
  public.answer_manage_request(uuid, boolean), public.seen_manage_request(uuid), public.managed_site_ids() to authenticated;

-- ─────────────────────────────────────────── Elegir cuenta, una vez
create function public.choose_plan(plan text, site uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  update public.profiles p set choose_plan = false where p.id = me and p.choose_plan and public.paid_accounts();
  if not found then
    raise exception 'No hay ninguna cuenta que elegir' using errcode = '42501';
  end if;
  -- Sin plan: la gratuita
  if choose_plan.plan is null then
    return;
  end if;
  insert into public.plan_requests (user_id, plan)
    select me, x from unnest(array['basica', choose_plan.plan]) x on conflict do nothing;
  if choose_plan.plan = 'sitio' and choose_plan.site is not null then
    perform public.request_site_management(choose_plan.site);
  end if;
end $$;
revoke all on function public.choose_plan(text, uuid) from public, anon;
grant execute on function public.choose_plan(text, uuid) to authenticated;

-- «No está en la lista»: quien ha pedido ser administrador puede pedir el rocódromo aunque aún no tenga la Básica
create function private.may_request_site() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_basic() or private.is_admin()
    or (public.paid_accounts() and exists (select 1 from public.plan_requests r where r.user_id = auth.uid() and r.plan = 'sitio'))
$$;
revoke all on function private.may_request_site() from public;

create or replace function private.can_add_request_photo(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select split_part(path, '/', 1) = auth.uid()::text
     and (private.may_request_site()
       or exists (select 1 from public.site_requests r where r.user_id = auth.uid() and r.id::text = split_part(path, '/', 2)))
     and (select count(*) < 150 and count(*) filter (where starts_with(o.name, auth.uid() || '/' || split_part(path, '/', 2) || '/')) < 12
            from storage.objects o
           where o.bucket_id = 'site-requests' and starts_with(o.name, auth.uid() || '/')
             and (o.created_at > now() - interval '1 day' or starts_with(o.name, auth.uid() || '/' || split_part(path, '/', 2) || '/')))
$$;

-- Igual que en 20270120110000; solo cambia quién puede
create or replace function public.request_site(id uuid, name text, kind text, lat double precision, lng double precision, photos text[],
  runs_it boolean default false, thumb text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  s uuid;
begin
  if not private.is_member() then
    raise exception 'Hace falta tener cuenta' using errcode = '42501';
  end if;
  -- Dos envíos a la vez de la misma persona, uno detrás de otro
  perform pg_advisory_xact_lock(hashtextextended('site_request:' || me, 0));
  select r.site_id into s from public.site_requests r where r.id = request_site.id and r.user_id = me;
  if found then
    return s;
  end if;
  if not private.may_request_site() then
    raise exception 'Para pedir rocódromos hace falta la Básica';
  end if;
  if (select count(*) from public.site_requests r where r.user_id = me and r.created_at > now() - interval '1 day') >= 20 then
    raise exception 'Has pedido 20 rocódromos en un día. Sigue mañana';
  end if;
  if lat is null or lng is null then
    raise exception 'Falta la ubicación';
  end if;
  if coalesce(cardinality(photos), 0) not between 1 and 6 or (select count(distinct p) from unnest(photos) p) <> cardinality(photos) then
    raise exception 'Hacen falta entre 1 y 6 fotos';
  end if;
  if exists (select 1 from unnest(photos) p where not coalesce(private.request_photo_ready(request_site.id, p), false)) then
    raise exception 'Falta subir alguna foto';
  end if;
  insert into public.sites (name, kind, is_private, lat, lng, status)
    values (btrim(request_site.name), request_site.kind, request_site.kind = 'rocodromo', request_site.lat, request_site.lng, 'pendiente')
    returning sites.id into s;
  insert into public.site_requests (id, site_id, user_id, name, kind, runs_it, thumb)
    values (request_site.id, s, me, btrim(request_site.name), request_site.kind, coalesce(request_site.runs_it, false), request_site.thumb);
  insert into public.site_request_photos (path, request_id, position)
    select p.path, request_site.id, p.n from unnest(photos) with ordinality p (path, n);
  return s;
end $$;
