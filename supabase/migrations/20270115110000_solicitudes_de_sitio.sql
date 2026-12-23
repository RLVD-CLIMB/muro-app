-- Pedir un rocódromo con fotos. La solicitud va aparte del sitio: guarda quién, sus fotos y en qué punto está.
-- Aprobarla da de alta el sitio y apunta a quien lo lleva; la suscripción es otro carril y no se toca.
create table public.site_requests (
  id uuid primary key,
  site_id uuid references public.sites (id) on delete set null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 60 and private.clean_line(name)),
  kind text not null default 'rocodromo' check (kind in ('rocodromo', 'calle')),
  state text not null default 'pendiente' check (state in ('pendiente', 'cambios', 'aprobado', 'rechazado')),
  note text check (note = btrim(note) and char_length(note) between 1 and 300 and private.clean_line(note)),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create unique index site_requests_one_open on public.site_requests (user_id) where state in ('pendiente', 'cambios');
create index site_requests_user on public.site_requests (user_id);
create index site_requests_site on public.site_requests (site_id);

create table public.site_request_photos (
  path text primary key,
  request_id uuid not null references public.site_requests (id) on delete cascade,
  position smallint not null check (position between 1 and 6),
  -- Qué falla, si hay que cambiarla
  issue text check (char_length(issue) between 1 and 80 and private.clean_line(issue)),
  unique (request_id, position)
);

create function private.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and is_owner)
$$;
-- Los archivos que ya tiene cada uno en el almacén: tope de 12 (dos solicitudes enteras)
create function private.can_add_request_photo(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_member() and split_part(path, '/', 1) = auth.uid()::text
     and (select count(*) from storage.objects o where o.bucket_id = 'site-requests' and o.name like auth.uid()::text || '/%') < 12
$$;
revoke all on function private.is_owner(), private.can_add_request_photo(text) from public;
grant execute on function private.is_owner(), private.can_add_request_photo(text) to authenticated;

alter table public.site_requests enable row level security;
alter table public.site_request_photos enable row level security;
revoke all on public.site_requests, public.site_request_photos from anon, authenticated;
grant select on public.site_requests, public.site_request_photos to authenticated;
create policy site_requests_read on public.site_requests for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_owner()));
create policy site_request_photos_read on public.site_request_photos for select to authenticated
  using (exists (select 1 from public.site_requests r where r.id = request_id));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('site-requests', 'site-requests', false, 20971520, array['image/jpeg']) on conflict (id) do nothing;
create policy "subir las fotos de mi solicitud" on storage.objects for insert to authenticated
  with check (bucket_id = 'site-requests' and private.can_add_request_photo(name));
create policy "ver las fotos de una solicitud" on storage.objects for select to authenticated
  using (bucket_id = 'site-requests' and (split_part(name, '/', 1) = (select auth.uid())::text or (select private.is_owner())));
create policy "borrar las fotos de una solicitud" on storage.objects for delete to authenticated
  using (bucket_id = 'site-requests' and (split_part(name, '/', 1) = (select auth.uid())::text or (select private.is_owner())));

-- Una foto vale si está subida en la carpeta de quien la pide y de esa solicitud
create function private.request_photo_ready(r uuid, path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select path ~ ('^' || auth.uid() || '/' || r || '/[0-9a-f-]{36}\.jpg$')
     and exists (select 1 from storage.objects o where o.bucket_id = 'site-requests' and o.name = path)
$$;
revoke all on function private.request_photo_ready(uuid, text) from public;

-- El identificador lo pone el móvil: si se corta la conexión, repetir el envío no crea otra
create function public.request_site(id uuid, name text, kind text, lat double precision, lng double precision, photos text[]) returns uuid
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
  if exists (select 1 from public.site_requests r where r.user_id = me and r.state in ('pendiente', 'cambios')) then
    raise exception 'Ya tienes una solicitud en marcha';
  end if;
  if (select count(*) from public.site_requests r where r.user_id = me and r.created_at > now() - interval '30 days') >= 3 then
    raise exception 'Has enviado varias solicitudes este mes. Espera unos días para enviar otra';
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
  insert into public.site_requests (id, site_id, user_id, name, kind) values (request_site.id, s, me, btrim(request_site.name), request_site.kind);
  insert into public.site_request_photos (path, request_id, position)
    select p.path, request_site.id, p.n from unnest(photos) with ordinality p (path, n);
  return s;
end $$;

create function public.replace_request_photo(r uuid, old text, new text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.site_requests q where q.id = r and q.user_id = auth.uid() and q.state = 'cambios' for update;
  if not found then
    raise exception 'Esa solicitud ya no espera fotos';
  end if;
  if not coalesce(private.request_photo_ready(r, new), false) then
    raise exception 'Falta subir alguna foto';
  end if;
  update public.site_request_photos p set path = new, issue = null where p.request_id = r and p.path = old and p.issue is not null;
  if not found then
    raise exception 'Esa foto no hay que cambiarla';
  end if;
  if not exists (select 1 from public.site_request_photos p where p.request_id = r and p.issue is not null) then
    update public.site_requests q set state = 'pendiente', note = null where q.id = r;
  end if;
end $$;

-- Quita la solicitud y su sitio; devuelve las fotos, que se borran del almacén desde la app
create function public.withdraw_site_request(r uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare
  s uuid;
  paths text[];
begin
  select q.site_id into s from public.site_requests q where q.id = r and q.user_id = auth.uid() and q.state in ('pendiente', 'cambios') for update;
  if not found then
    raise exception 'Esa solicitud ya no está en marcha';
  end if;
  select coalesce(array_agg(p.path), '{}') into paths from public.site_request_photos p where p.request_id = r;
  delete from public.site_requests q where q.id = r;
  -- Si el administrador ya había montado una pared, el sitio se queda y lo borra él
  delete from public.sites t where t.id = s and not exists (select 1 from public.wall_versions w where w.site_id = s);
  return paths;
end $$;

create function private.open_request(r uuid) returns public.site_requests
language plpgsql security definer set search_path = '' as $$
declare q public.site_requests;
begin
  if not private.is_owner() then
    raise exception 'Solo el administrador principal revisa las solicitudes' using errcode = '42501';
  end if;
  select * into q from public.site_requests x where x.id = r and x.state in ('pendiente', 'cambios') for update;
  if not found then
    raise exception 'Esa solicitud ya no está en marcha';
  end if;
  return q;
end $$;
revoke all on function private.open_request(uuid) from public;

create function public.approve_site_request(r uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare q public.site_requests := private.open_request(r);
begin
  update public.sites set status = 'aprobado' where id = q.site_id;
  insert into public.site_admins (site_id, user_id) values (q.site_id, q.user_id) on conflict do nothing;
  update public.site_request_photos set issue = null where request_id = r;
  update public.site_requests set state = 'aprobado', note = null, decided_at = now() where id = r;
end $$;

-- issues: { ruta de la foto: qué falla }
create function public.ask_request_photos(r uuid, issues jsonb, note text) returns void
language plpgsql security definer set search_path = '' as $$
declare q public.site_requests := private.open_request(r);
begin
  update public.site_request_photos p set issue = nullif(btrim(issues ->> p.path), '') where p.request_id = r;
  if not exists (select 1 from public.site_request_photos p where p.request_id = r and p.issue is not null) then
    raise exception 'Marca al menos una foto';
  end if;
  update public.site_requests x set state = 'cambios', note = nullif(btrim(ask_request_photos.note), '') where x.id = r;
end $$;

create function public.reject_site_request(r uuid, note text) returns text[]
language plpgsql security definer set search_path = '' as $$
declare
  q public.site_requests := private.open_request(r);
  paths text[];
begin
  if coalesce(btrim(note), '') = '' then
    raise exception 'Escribe el motivo';
  end if;
  if exists (select 1 from public.wall_versions w where w.site_id = q.site_id) then
    raise exception 'Borra antes la pared que has montado';
  end if;
  select coalesce(array_agg(p.path), '{}') into paths from public.site_request_photos p where p.request_id = r;
  delete from public.site_request_photos p where p.request_id = r;
  update public.site_requests x set state = 'rechazado', note = btrim(reject_site_request.note), decided_at = now() where x.id = r;
  delete from public.sites t where t.id = q.site_id;
  return paths;
end $$;

revoke all on function public.request_site(uuid, text, text, double precision, double precision, text[]), public.replace_request_photo(uuid, text, text),
  public.withdraw_site_request(uuid), public.approve_site_request(uuid), public.ask_request_photos(uuid, jsonb, text), public.reject_site_request(uuid, text) from public, anon;
grant execute on function public.request_site(uuid, text, text, double precision, double precision, text[]), public.replace_request_photo(uuid, text, text),
  public.withdraw_site_request(uuid), public.approve_site_request(uuid), public.ask_request_photos(uuid, jsonb, text), public.reject_site_request(uuid, text) to authenticated;
