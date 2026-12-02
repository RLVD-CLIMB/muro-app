-- Topes totales por usuario (además del de ascensiones por día): nadie llena la base a base de peticiones.
create or replace function public.guard_limit_ascents() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.ascents where user_id = new.user_id and climbed_on = new.climbed_on) >= 200 then
    raise exception 'Demasiadas ascensiones en un día' using errcode = '23514';
  end if;
  if (select count(*) from public.ascents where user_id = new.user_id) >= 20000 then
    raise exception 'Demasiadas ascensiones en total' using errcode = '23514';
  end if;
  return new;
end $$;

create function public.guard_limit_problems() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.problems where setter_id = new.setter_id) >= 2000 then
    raise exception 'Demasiados bloques de una misma persona' using errcode = '23514';
  end if;
  return new;
end $$;

create trigger problems_tope before insert on public.problems for each row execute function public.guard_limit_problems();
revoke all on function public.guard_limit_problems() from public, anon, authenticated;
