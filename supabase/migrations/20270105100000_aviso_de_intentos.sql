-- La app avisa desde el tercer fallo con un código, y el quinto bloquea una hora entera desde ese momento
-- (antes la hora contaba desde el primero).
create or replace function private.register_user_failure(u uuid) returns void
language sql volatile security definer set search_path = '' as $$
  insert into private.invite_failures as f (user_id, failures, window_start) values (u, 1, now())
  on conflict (user_id) do update set
    failures = case when f.window_start <= now() - interval '1 hour' then 1 else f.failures + 1 end,
    window_start = case when f.window_start <= now() - interval '1 hour' or f.failures + 1 >= 5 then now() else f.window_start end
$$;

-- Cuántos intentos le quedan a quien pregunta (solo los suyos)
create function public.code_tries_left() returns int
language sql stable security definer set search_path = '' as $$
  select greatest(5 - coalesce(
    (select failures from private.invite_failures where user_id = auth.uid() and window_start > now() - interval '1 hour'), 0), 0)
$$;

revoke all on function public.code_tries_left() from public, anon;
grant execute on function public.code_tries_left() to authenticated;
