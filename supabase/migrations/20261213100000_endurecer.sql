-- Endurecimiento tras una revisión de seguridad.

-- 1. Supabase da por defecto TRUNCATE, REFERENCES y TRIGGER a anon y authenticated sobre cada tabla.
--    La API no los usa, pero TRUNCATE se salta las políticas de RLS: fuera, y también en las tablas futuras.
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke truncate, references, trigger on tables from anon, authenticated;

-- 2. Una ascensión no puede ser del futuro (con un día de margen por la zona horaria) ni de antes de 2020:
--    cuenta para rankings, retos e insignias.
create function public.guard_ascent_date() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.climbed_on > current_date + 1 or new.climbed_on < date '2020-01-01' then
    raise exception 'La fecha de la ascensión no es válida' using errcode = '23514';
  end if;
  return new;
end $$;

create trigger ascents_date before insert or update of climbed_on on public.ascents
  for each row execute function public.guard_ascent_date();

-- 3. Un bloque publicado tiene, al terminar la operación, al menos una presa de salida y una de top
--    (la pantalla de crear ya lo pide; esto cierra el camino de escribir directamente en la tabla).
create function public.check_published_problem(pid uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.problems p where p.id = pid and not p.is_draft)
     and not (exists (select 1 from public.problem_holds h where h.problem_id = pid and h.role = 'start')
              and exists (select 1 from public.problem_holds h where h.problem_id = pid and h.role = 'top')) then
    raise exception 'Un bloque publicado necesita una presa de salida y una de top' using errcode = '23514';
  end if;
end $$;

create function public.guard_published_problem() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.check_published_problem(new.id);
  return null;
end $$;

create function public.guard_published_holds() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.check_published_problem(old.problem_id);
  return null;
end $$;

create constraint trigger problems_publicados after insert or update of is_draft on public.problems
  deferrable initially deferred for each row execute function public.guard_published_problem();
create constraint trigger problem_holds_publicados after delete or update on public.problem_holds
  deferrable initially deferred for each row execute function public.guard_published_holds();

-- 4. Los perfiles (nombre y apellido, quién es admin…) solo los leen los miembros y cada uno el suyo.
--    Quien tiene cuenta pero no se ha unido ya no ve los de los autores; los visitantes siguen viendo solo nombre y número.
drop policy "leer perfiles" on public.profiles;
create policy "visitantes ven a los autores" on public.profiles for select to anon
  using (exists (select 1 from public.problems p where p.setter_id = profiles.id and not p.is_draft));
create policy "miembros leen perfiles, cada uno el suyo" on public.profiles for select to authenticated
  using ((select private.is_member()) or id = (select auth.uid()));

-- 5. Topes, para que nadie llene la base a base de peticiones: ascensiones por día, presas por bloque y bloques por carpeta.
create function public.guard_limit_ascents() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.ascents where user_id = new.user_id and climbed_on = new.climbed_on) >= 200 then
    raise exception 'Demasiadas ascensiones en un día' using errcode = '23514';
  end if;
  return new;
end $$;

create function public.guard_limit_holds() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.problem_holds where problem_id = new.problem_id) >= 120 then
    raise exception 'Demasiadas presas en un bloque' using errcode = '23514';
  end if;
  return new;
end $$;

create function public.guard_limit_folder() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.folder_problems where folder_id = new.folder_id) >= 1000 then
    raise exception 'Demasiados bloques en una carpeta' using errcode = '23514';
  end if;
  return new;
end $$;

create trigger ascents_tope before insert on public.ascents for each row execute function public.guard_limit_ascents();
create trigger problem_holds_tope before insert on public.problem_holds for each row execute function public.guard_limit_holds();
create trigger folder_problems_tope before insert on public.folder_problems for each row execute function public.guard_limit_folder();

-- 6. El bucket de fotos del muro: solo imágenes y de tamaño razonable (solo el admin sube, pero por si acaso)
update storage.buckets set file_size_limit = 20971520, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
  where id = 'wall-photos';

-- 7. Textos sin caracteres de control ni de dirección (U+202E y compañía) ni espacios invisibles: sirven para que un nombre
--    parezca otro, o para esconder instrucciones a una persona o a una IA que lea la pantalla. Se permite el unión de emojis
--    (U+200D) y el selector de emoji (U+FE0F), y los saltos de línea y tabuladores solo en la descripción de un bloque.
alter table public.profiles
  add constraint profiles_display_name_limpio check (display_name !~ '[\u0000-\u001f\u007f-\u009f\u200b\u200c\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]'),
  add constraint profiles_first_name_limpio check (first_name is null or first_name !~ '[\u0000-\u001f\u007f-\u009f\u200b\u200c\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]'),
  add constraint profiles_last_name_limpio check (last_name is null or last_name !~ '[\u0000-\u001f\u007f-\u009f\u200b\u200c\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]'),
  add constraint profiles_nickname_limpio check (nickname is null or nickname !~ '[\u0000-\u001f\u007f-\u009f\u200b\u200c\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]');
alter table public.problems
  add constraint problems_name_limpio check (name !~ '[\u0000-\u001f\u007f-\u009f\u200b\u200c\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]'),
  add constraint problems_description_limpia check (description !~ '[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b\u200c\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]');
alter table public.folders
  add constraint folders_name_limpio check (name !~ '[\u0000-\u001f\u007f-\u009f\u200b\u200c\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]');
alter table public.badge_defs
  add constraint badge_defs_name_limpio check (name !~ '[\u0000-\u001f\u007f-\u009f\u200b\u200c\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]'),
  add constraint badge_defs_icon_limpio check (icon !~ '[\u0000-\u001f\u007f-\u009f\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]');

-- Estas funciones son de los disparadores: nadie las llama a mano
revoke all on function public.guard_ascent_date(), public.check_published_problem(uuid), public.guard_published_problem(),
  public.guard_published_holds(), public.guard_limit_ascents(), public.guard_limit_holds(), public.guard_limit_folder()
  from public, anon, authenticated;
