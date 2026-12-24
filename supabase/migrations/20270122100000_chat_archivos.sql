-- Fotos y vídeos del chat en R2 (docs/almacen-r2.md). La base decide quién sube, qué y cuánto;
-- la función `archivos` solo firma las direcciones de lo que la base admite. Va ANTES que la app: solo añade.

create table public.chat_files (
  path text primary key,
  message_id uuid not null, -- sin clave: se apunta antes de enviar el mensaje, y tiene que quedar si se borra la cuenta, para poder limpiarlo
  coach_id uuid not null,
  client_id uuid not null,
  owner_id uuid not null,
  kind text not null check (kind in ('video', 'image', 'poster', 'audio')),
  bytes bigint not null check (bytes > 0),
  created_at timestamptz not null default now()
);
create index chat_files_message_idx on public.chat_files (message_id);
alter table public.chat_files enable row level security; -- sin políticas: solo se toca con estas funciones
revoke all on public.chat_files from public, anon, authenticated;

/* Apunta lo que se va a subir y dice dónde va. En v60/ el almacén borra a los 60 días. */
create function public.reserve_chat_files(m uuid, coach uuid, client uuid, files jsonb)
returns table (n int, kind text, path text)
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid(); mb constant bigint := 1024 * 1024;
  used bigint; mine bigint; good boolean;
begin
  if m is null or not exists (select 1 from public.coach_clients cc
    where cc.coach_id = coach and cc.client_id = client and cc.status = 'activo' and me in (coach, client)) then
    raise exception 'Ya no entrenáis juntos' using errcode = '42501';
  end if;
  if exists (select 1 from public.messages msg where msg.id = m) then
    raise exception 'Ese mensaje ya está enviado' using errcode = '23505';
  end if;

  if jsonb_typeof(files) = 'array' and jsonb_array_length(files) between 1 and 8
    and not jsonb_path_exists(files, 'strict $[*].type() ? (@ != "object")') then
    select count(distinct (f.n, f.kind)) = count(*) and bool_and(coalesce(f.n between 0 and 3 and f.bytes > 0 and case f.kind
        when 'video' then f.type = 'video/mp4' and f.bytes <= 60 * mb
        when 'image' then f.type in ('image/jpeg', 'image/png', 'image/webp') and f.bytes <= 5 * mb
        when 'poster' then f.type = 'image/jpeg' and f.bytes <= mb
        when 'audio' then f.type in ('audio/mp4', 'audio/webm') and f.bytes <= 5 * mb end, false))
      into good from jsonb_to_recordset(files) f(n int, kind text, type text, bytes bigint);
  end if;
  if good is not true then
    raise exception 'Ese archivo no se puede enviar' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtext('chat_files')); -- de uno en uno: dos a la vez no se saltan el tope
  if exists (select 1 from public.chat_files c where c.message_id = m and c.owner_id <> me) then
    raise exception 'Ese mensaje no es tuyo' using errcode = '42501';
  end if;
  -- Lo apuntado no se borra ni se rebaja al repetir: su permiso de subida sigue valiendo, y así el tope no se salta
  return query insert into public.chat_files as c (path, message_id, coach_id, client_id, owner_id, kind, bytes)
    select concat_ws('/', case f.kind when 'video' then 'v60' else 'fijo' end, coach, client, m, f.n)
        || case f.kind when 'poster' then '-p' else '' end
        || case f.type when 'image/jpeg' then '.jpg' when 'image/png' then '.png' when 'image/webp' then '.webp' when 'audio/mp4' then '.m4a' when 'audio/webm' then '.webm' else '.mp4' end,
      m, coach, client, me, f.kind, f.bytes
    from jsonb_to_recordset(files) f(n int, kind text, type text, bytes bigint)
    on conflict on constraint chat_files_pkey do update set bytes = greatest(c.bytes, excluded.bytes), created_at = now()
    returning substring(c.path from '/(\d)(?:-p)?\.\w+$')::int, c.kind, c.path;

  select coalesce(sum(c.bytes), 0), coalesce(sum(c.bytes) filter (where c.owner_id = me), 0) into used, mine from public.chat_files c
    where not (c.path like 'v60/%' and c.created_at < now() - interval '61 days');
  if mine > 1024 * mb then raise exception 'Has llegado a tu tope de 1 GB. Elimina algún mensaje con vídeo.'; end if;
  if used > 8 * 1024 * mb then raise exception 'No queda sitio para más fotos ni vídeos. Elimina algún mensaje con vídeo.'; end if;
end $$;

/* De estas rutas, las de mis conversaciones: también cuando ya no entrenamos juntos */
create function public.chat_files_to_see(paths text[]) returns setof text
language sql stable security definer set search_path = '' as $$
  select c.path from public.chat_files c where c.path = any (paths) and auth.uid() in (c.coach_id, c.client_id)
$$;

/* Lo que ya no es de nadie: eliminado, caducado, a medio subir desde ayer o de una cuenta borrada */
create function public.chat_files_to_clean() returns setof text
language sql stable security definer set search_path = '' as $$
  select c.path from public.chat_files c left join public.messages msg on msg.id = c.message_id
   where msg.deleted_at is not null
      or (msg.id is null and (c.created_at < now() - interval '1 day'
        or (select count(*) from public.profiles p where p.id in (c.coach_id, c.client_id)) < 2))
      or (c.path like 'v60/%' and c.created_at < now() - interval '61 days')
   order by c.created_at limit 50
$$;

/* Lo reciente se queda apuntado: su dirección para subir vale 15 minutos y podría volver a aparecer */
create function public.forget_chat_files(paths text[]) returns void
language sql security definer set search_path = '' as $$
  delete from public.chat_files c where c.path = any (paths) and c.created_at < now() - interval '20 minutes'
$$;

revoke all on function public.reserve_chat_files(uuid, uuid, uuid, jsonb), public.chat_files_to_see(text[]),
  public.chat_files_to_clean(), public.forget_chat_files(text[]) from public, anon, authenticated;
grant execute on function public.reserve_chat_files(uuid, uuid, uuid, jsonb), public.chat_files_to_see(text[]) to authenticated;
grant execute on function public.chat_files_to_clean(), public.forget_chat_files(text[]) to service_role;
