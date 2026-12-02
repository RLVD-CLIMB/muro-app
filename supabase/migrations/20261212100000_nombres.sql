-- Nombre, apellido y apodo. Lo que se enseña (display_name) es el apodo y, si no hay, el nombre.
-- Uno de los dos, apodo o nombre, tiene que estar siempre relleno.

alter table public.profiles
  add column first_name text check (char_length(btrim(first_name)) <= 40),
  add column last_name text check (char_length(btrim(last_name)) <= 40),
  add column nickname text check (char_length(btrim(nickname)) <= 40);

-- Quien ya estaba: su nombre de siempre pasa a ser el nombre
update public.profiles set first_name = display_name;

create function public.sync_display_name() returns trigger language plpgsql as $$
begin
  if btrim(coalesce(new.first_name, '')) = '' and btrim(coalesce(new.nickname, '')) = '' then
    -- Las cuentas que se crean por otros caminos solo traen display_name
    if tg_op = 'INSERT' then
      new.first_name := new.display_name;
    else
      raise exception 'Pon el nombre o el apodo' using errcode = '23514';
    end if;
  end if;
  new.display_name := coalesce(nullif(btrim(new.nickname), ''), btrim(new.first_name));
  return new;
end $$;

create trigger profiles_sync_display_name before insert or update on public.profiles
  for each row execute function public.sync_display_name();

grant update (first_name, last_name, nickname) on public.profiles to authenticated;
