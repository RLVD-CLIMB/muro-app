-- Cada persona con la Básica pide los rocódromos que quiera, y cada solicitud va por su cuenta.
-- Al aprobarla lo lleva el administrador principal, salvo que él haya encendido la pregunta «¿Lo llevas tú?» y quien pide diga que sí.
drop index public.site_requests_one_open;
-- Hasta ahora solo lo pedía quien lo llevaba; desde ahora, si no se dice, no
alter table public.site_requests add column runs_it boolean not null default true;
alter table public.site_requests alter column runs_it set default false;
-- La miniatura de la lista va dentro: abrir veinte fotos enteras para verlas a 56 px gastaría los datos del móvil
alter table public.site_requests add column thumb text
  check (char_length(thumb) <= 16000 and thumb ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$');

alter table public.group_settings add column ask_site_manager boolean not null default false;
create function public.ask_site_manager() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select g.ask_site_manager from public.group_settings g where g.id = 1), false)
$$;
create function public.set_ask_site_manager(value boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_owner() then
    raise exception 'Solo el administrador principal decide si se pregunta' using errcode = '42501';
  end if;
  update public.group_settings set ask_site_manager = coalesce(value, false) where id = 1;
end $$;
revoke all on function public.ask_site_manager(), public.set_ask_site_manager(boolean) from public, anon;
grant execute on function public.ask_site_manager(), public.set_ask_site_manager(boolean) to authenticated;

-- Doce archivos por solicitud (seis y sus cambios) y 150 al día por persona. Quien ya la pidió puede cambiar una foto aunque pierda la Básica
create or replace function private.can_add_request_photo(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select split_part(path, '/', 1) = auth.uid()::text
     and (private.has_basic() or private.is_admin()
       or exists (select 1 from public.site_requests r where r.user_id = auth.uid() and r.id::text = split_part(path, '/', 2)))
     and (select count(*) < 150 and count(*) filter (where starts_with(o.name, auth.uid() || '/' || split_part(path, '/', 2) || '/')) < 12
            from storage.objects o
           where o.bucket_id = 'site-requests' and starts_with(o.name, auth.uid() || '/')
             and (o.created_at > now() - interval '1 day' or starts_with(o.name, auth.uid() || '/' || split_part(path, '/', 2) || '/')))
$$;

-- Los dos últimos datos tienen valor por defecto: las versiones abiertas de la app siguen enviando sin ellos
drop function public.request_site(uuid, text, text, double precision, double precision, text[]);
create function public.request_site(id uuid, name text, kind text, lat double precision, lng double precision, photos text[],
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
  if not private.has_basic() and not private.is_admin() then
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
revoke all on function public.request_site(uuid, text, text, double precision, double precision, text[], boolean, text) from public, anon;
grant execute on function public.request_site(uuid, text, text, double precision, double precision, text[], boolean, text) to authenticated;

-- Con la pregunta apagada lo lleva siempre quien aprueba, que es el administrador principal
create or replace function public.approve_site_request(r uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare q public.site_requests := private.open_request(r);
begin
  update public.sites set status = 'aprobado' where id = q.site_id;
  insert into public.site_admins (site_id, user_id)
    values (q.site_id, case when q.runs_it and public.ask_site_manager() then q.user_id else auth.uid() end) on conflict do nothing;
  update public.site_request_photos set issue = null where request_id = r;
  update public.site_requests set state = 'aprobado', note = null, decided_at = now() where id = r;
end $$;

-- Igual que antes, y la miniatura se va con las fotos
create or replace function public.reject_site_request(r uuid, note text) returns text[]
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
  update public.site_requests x set state = 'rechazado', note = btrim(reject_site_request.note), thumb = null, decided_at = now() where x.id = r;
  delete from public.sites t where t.id = q.site_id;
  return paths;
end $$;
