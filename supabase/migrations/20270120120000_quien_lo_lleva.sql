-- El administrador principal decide quién lleva cada rocódromo: una o varias personas, al aprobarlo y cuando haga falta.
-- Llevarlo y la suscripción «sitio» siguen siendo dos cosas: aquí se activa la de quien se diga, y quien lo deja conserva la suya.
create function private.add_site_admins(s uuid, who uuid[], with_plan uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from unnest(who) u where not exists (select 1 from public.profiles p where p.id = u and not p.is_generic)) then
    raise exception 'Esa persona ya no tiene cuenta';
  end if;
  insert into public.site_admins (site_id, user_id) select distinct s, u from unnest(who) u on conflict do nothing;
  if not exists (select 1 from public.site_admins a where a.site_id = s) then
    raise exception 'Tiene que llevarlo al menos una persona';
  end if;
  insert into public.subscriptions (user_id, plans)
    select a.user_id, array['basica', 'sitio'] from public.site_admins a where a.site_id = s and a.user_id = any (with_plan)
    on conflict (user_id) do update set updated_at = now(),
      plans = array(select distinct unnest(public.subscriptions.plans || array['sitio']));
end $$;
revoke all on function private.add_site_admins(uuid, uuid[], uuid[]) from public;

-- Se dice quién empieza y quién lo deja, no la lista entera: quien acepte un enlace mientras tanto no se queda fuera
create function public.change_site_admins(s uuid, added uuid[], removed uuid[], with_plan uuid[] default '{}') returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_owner() then
    raise exception 'Solo el administrador principal decide quién lo lleva' using errcode = '42501';
  end if;
  -- Dos cambios a la vez, uno detrás de otro: siempre queda alguien
  perform 1 from public.sites t where t.id = s and t.status = 'aprobado' for update;
  if not found then
    raise exception 'Primero hay que aprobar el rocódromo';
  end if;
  delete from public.site_admins a where a.site_id = s and a.user_id = any (removed);
  perform private.add_site_admins(s, added, with_plan);
end $$;
revoke all on function public.change_site_admins(uuid, uuid[], uuid[], uuid[]) from public, anon;
grant execute on function public.change_site_admins(uuid, uuid[], uuid[], uuid[]) to authenticated;

-- Sin decir quién (versiones de la app que siguen abiertas): quien lo pide si ya es administrador y no ha dicho que no; si no, el principal
drop function public.approve_site_request(uuid);
create function public.approve_site_request(r uuid, managers uuid[] default null, with_plan uuid[] default '{}') returns void
language plpgsql security definer set search_path = '' as $$
declare q public.site_requests := private.open_request(r);
begin
  update public.sites set status = 'aprobado' where id = q.site_id;
  perform private.add_site_admins(q.site_id, coalesce(managers, array[case
    when (q.runs_it or not public.ask_site_manager())
     and (exists (select 1 from public.profiles p where p.id = q.user_id and p.is_admin)
       or exists (select 1 from public.subscriptions x where x.user_id = q.user_id and 'sitio' = any (x.plans)))
    then q.user_id else auth.uid() end]), with_plan);
  update public.site_request_photos set issue = null where request_id = r;
  update public.site_requests set state = 'aprobado', note = null, decided_at = now() where id = r;
end $$;
revoke all on function public.approve_site_request(uuid, uuid[], uuid[]) from public, anon;
grant execute on function public.approve_site_request(uuid, uuid[], uuid[]) to authenticated;
