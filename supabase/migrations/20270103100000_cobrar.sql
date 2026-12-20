-- «Cobrar», persona a persona. Apagado para todos: aún no hay pasarela de pago, solo queda apuntado.
alter table public.subscriptions add column charge boolean not null default false;

create function public.set_charge(u uuid, value boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles where id = (select auth.uid()) and is_owner) then
    raise exception 'Solo el administrador principal decide a quién se cobra' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where id = u and not is_generic) then
    raise exception 'Ese usuario no existe';
  end if;
  insert into public.subscriptions (user_id, charge) values (u, value)
    on conflict (user_id) do update set charge = excluded.charge, updated_at = now();
end $$;
revoke all on function public.set_charge(uuid, boolean) from public, anon;
grant execute on function public.set_charge(uuid, boolean) to authenticated;
