-- El entrenador pasa a otro día una sesión de su cliente. Hasta ahora solo podía el cliente: el registro es suyo y así
-- sigue (ni marcas, ni esfuerzo, ni comentario). Solo cambia el día, de sesiones sin hacer y de planes del entrenador.
create function public.move_session(client uuid, session uuid, w integer, target date) returns void
language plpgsql security definer set search_path = '' as $$
declare
  the_plan uuid := private.session_plan(session);
  planned date;
begin
  select date_trunc('week', p.start_date)::date + (w - 1) * 7 + s.weekday into planned
  from public.plans p join public.plan_sessions s on s.id = session
  where p.id = the_plan and p.owner_id = auth.uid() and private.coaches(client)
    and (p.client_id = client
      or exists (select 1 from public.training_group_members m where m.group_id = p.group_id and m.client_id = client))
    and w between 1 and (select sum(b.weeks) from public.plan_blocks b where b.plan_id = the_plan);
  if planned is null then
    raise exception 'Ese plan no es tuyo' using errcode = '42501';
  end if;
  if target is null or abs(target - planned) > 14 then
    raise exception 'Solo se puede mover dos semanas como mucho' using errcode = '22023';
  end if;
  insert into public.session_logs as l (client_id, plan_id, plan_session_id, week, scheduled_date, date)
  values (client, the_plan, session, w, planned, target)
  on conflict (client_id, plan_session_id, week) do update set date = excluded.date where not l.done;
  if not found then
    raise exception 'Esa sesión ya está hecha' using errcode = '22023';
  end if;
end $$;
revoke all on function public.move_session(uuid, uuid, integer, date) from public, anon;
grant execute on function public.move_session(uuid, uuid, integer, date) to authenticated;
