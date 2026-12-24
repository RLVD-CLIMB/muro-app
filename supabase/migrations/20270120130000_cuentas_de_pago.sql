-- «Activar cuentas de pago»: un solo interruptor del administrador principal para todo lo de pago. Nace apagado.
-- No cobra a nadie: todavía no hay pasarela de pago. Encendido, se ve cómo pedir un plan y él ve quién lo pide.
alter table public.group_settings add column paid_accounts boolean not null default false;
create function public.paid_accounts() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select g.paid_accounts from public.group_settings g where g.id = 1), false)
$$;
create function public.set_paid_accounts(value boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_owner() then
    raise exception 'Solo el administrador principal activa las cuentas de pago' using errcode = '42501';
  end if;
  update public.group_settings set paid_accounts = coalesce(value, false) where id = 1;
end $$;
revoke all on function public.paid_accounts(), public.set_paid_accounts(boolean) from public, anon;
grant execute on function public.paid_accounts(), public.set_paid_accounts(boolean) to authenticated;

-- «Quiero este plan»: queda apuntado hasta que el principal lo activa o lo descarta
create table public.plan_requests (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  plan text not null check (plan in ('basica', 'entrenamiento', 'entrenador', 'sitio')),
  created_at timestamptz not null default now(),
  primary key (user_id, plan)
);
alter table public.plan_requests enable row level security;
revoke all on public.plan_requests from anon, authenticated;
grant select, delete, insert (plan) on public.plan_requests to authenticated;
create policy plan_requests_read on public.plan_requests for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_owner()));
create policy plan_requests_drop on public.plan_requests for delete to authenticated
  using (user_id = (select auth.uid()) or (select private.is_owner()));
create policy plan_requests_ask on public.plan_requests for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.is_member()) and (select public.paid_accounts())
    and not case when plan = 'basica' then private.has_basic() else private.has_plan(plan) end);

-- Al activarlo deja de estar pedido. La Básica va con cualquier plan
create function private.plan_granted() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.plan_requests r
   where r.user_id = new.user_id and (r.plan = any (new.plans) or (r.plan = 'basica' and cardinality(new.plans) > 0));
  return null;
end $$;
revoke all on function private.plan_granted() from public;
create trigger plan_granted after insert or update of plans on public.subscriptions
  for each row execute function private.plan_granted();
