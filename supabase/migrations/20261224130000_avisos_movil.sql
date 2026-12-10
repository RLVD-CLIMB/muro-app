-- Avisos en el móvil: la dirección de cada aparato que los ha activado.
create table public.push_subscriptions (
  endpoint text primary key
    -- Solo los servicios de avisos conocidos: el servidor hará una petición a esta dirección
    check (char_length(endpoint) <= 1000 and endpoint ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/'),
  user_id uuid not null references public.profiles (id) on delete cascade,
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{40,200}=*$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{10,100}=*$'),
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;
grant select, delete on public.push_subscriptions to authenticated;
create policy "ver mis aparatos" on public.push_subscriptions for select to authenticated using (user_id = (select auth.uid()));
create policy "quitar mis aparatos" on public.push_subscriptions for delete to authenticated using (user_id = (select auth.uid()));

-- Por función: si el aparato era de otra cuenta (un móvil compartido), pasa a ser de quien lo activa ahora.
create function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists (select 1 from public.profiles where id = auth.uid()) then
    raise exception 'Hace falta entrar' using errcode = '42501';
  end if;
  delete from public.push_subscriptions where endpoint = p_endpoint;
  -- Como mucho diez aparatos por persona: se olvida el más antiguo
  delete from public.push_subscriptions where endpoint in (
    select endpoint from public.push_subscriptions where user_id = auth.uid() order by created_at desc offset 9);
  insert into public.push_subscriptions (endpoint, user_id, p256dh, auth) values (p_endpoint, auth.uid(), p_p256dh, p_auth);
end $$;
revoke all on function public.save_push_subscription(text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text) to authenticated;
