-- Nombre de usuario sin repetidos (sin distinguir mayúsculas ni espacios de los lados).
create unique index profiles_nickname_unico on public.profiles (lower(btrim(nickname))) where btrim(nickname) <> '';

-- Para avisar en el alta, antes de crear la cuenta: solo dice si está libre, no de quién es.
create function public.nickname_free(nick text) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.profiles
    where lower(btrim(nickname)) = lower(btrim(nick)) and id is distinct from auth.uid())
$$;
revoke all on function public.nickname_free(text) from public;
grant execute on function public.nickname_free(text) to anon, authenticated;
