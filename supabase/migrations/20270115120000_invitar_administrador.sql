-- Invitar a quien lleva un rocódromo: un enlace para una persona, que caduca a los 7 días.
-- Se guarda solo su huella: quien lea la tabla no puede usarlo.
create table public.site_invites (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites (id) on delete cascade,
  token_hash bytea not null unique,
  with_plan boolean not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  used_by uuid references public.profiles (id) on delete set null,
  used_at timestamptz
);
create index site_invites_site on public.site_invites (site_id);
create index site_invites_used_by on public.site_invites (used_by);
alter table public.site_invites enable row level security;
-- Sin políticas ni permisos: solo la tocan las dos funciones
revoke all on public.site_invites from anon, authenticated;

create function private.invite_hash(token text) returns bytea
language sql immutable set search_path = '' as $$ select sha256(convert_to(token, 'UTF8')) $$;
revoke all on function private.invite_hash(text) from public;

create function public.create_site_invite(s uuid, with_plan boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not private.is_owner() then
    raise exception 'Solo el administrador principal invita' using errcode = '42501';
  end if;
  if not exists (select 1 from public.sites where id = s and status = 'aprobado') then
    raise exception 'Primero hay que aprobar el rocódromo';
  end if;
  delete from public.site_invites where used_at is null and expires_at < now();
  insert into public.site_invites (site_id, token_hash, with_plan) values (s, private.invite_hash(token), coalesce(create_site_invite.with_plan, false));
  return token;
end $$;

-- Devuelve el sitio y si ya lo puede gestionar
create function public.accept_site_invite(token text, name text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  inv public.site_invites;
begin
  if me is null then
    raise exception 'Hace falta iniciar sesión' using errcode = '42501';
  end if;
  if not exists (select 1 from auth.users where id = me and email_confirmed_at is not null) then
    raise exception 'Confirma tu email antes de aceptar' using errcode = '42501';
  end if;
  -- Bloquear la fila: dos personas no pueden usar el mismo enlace a la vez
  select * into inv from public.site_invites where token_hash = private.invite_hash(coalesce(accept_site_invite.token, '')) for update;
  if inv.id is null or (inv.used_at is not null and inv.used_by is distinct from me) or (inv.used_at is null and inv.expires_at < now())
    or not exists (select 1 from public.sites where id = inv.site_id and status = 'aprobado') then
    raise exception 'Este enlace ya no vale. Pide otro a quien te lo mandó';
  end if;
  if inv.used_at is null then
    if not exists (select 1 from public.profiles where id = me) then
      -- Con la Básica, pero sin abrirle ninguna pared: no ha entrado con el código del grupo
      perform set_config('muro.free', 'on', true);
      insert into public.profiles (id, display_name) values (me, btrim(accept_site_invite.name));
      perform set_config('muro.free', '', true);
      insert into public.subscriptions (user_id, plans) values (me, array['basica']) on conflict (user_id) do nothing;
    end if;
    insert into public.site_admins (site_id, user_id) values (inv.site_id, me) on conflict do nothing;
    if inv.with_plan then
      insert into public.subscriptions (user_id, plans) values (me, array['sitio'])
        on conflict (user_id) do update set updated_at = now(),
          plans = array(select distinct unnest(public.subscriptions.plans || array['sitio']));
    end if;
    update public.site_invites set used_by = me, used_at = now() where id = inv.id;
  end if;
  return jsonb_build_object('site', inv.site_id, 'active', private.manages_site(inv.site_id));
end $$;

-- Deja de llevarlo. Su suscripción va aparte y no se toca
create function public.remove_site_admin(s uuid, u uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_owner() then
    raise exception 'Solo el administrador principal cambia quién lo lleva' using errcode = '42501';
  end if;
  delete from public.site_admins where site_id = s and user_id = u;
end $$;

revoke all on function public.create_site_invite(uuid, boolean), public.accept_site_invite(text, text), public.remove_site_admin(uuid, uuid) from public, anon;
grant execute on function public.create_site_invite(uuid, boolean), public.accept_site_invite(text, text), public.remove_site_admin(uuid, uuid) to authenticated;
