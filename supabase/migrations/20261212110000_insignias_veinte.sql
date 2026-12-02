-- Veinte formas de medir una insignia, y las cuatro de la app pasan a ser filas que el administrador puede editar.

do $$
declare c record;
begin
  for c in select conname from pg_constraint
    where conrelid = 'public.badge_defs'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%kind%'
  loop
    execute format('alter table public.badge_defs drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.badge_defs
  add constraint badge_defs_tipo check (kind in (
    'bloques', 'dia', 'semana', 'mes', 'dias', 'racha', 'semanas', 'grado', 'grados', 'dificiles',
    'repetir', 'rey', 'creados', 'autores', 'sinCompartir', 'finde', 'estrellas5', 'puntos', 'escalera', 'meses')),
  -- Los tipos que miran un grado lo llevan; los demás no
  add constraint badge_defs_grado check ((kind in ('grado', 'dificiles')) = (grade is not null));

insert into public.badge_defs (name, icon, kind, target, grade, created_at)
select v.name, v.icon, v.kind, v.target, v.grade, now() - v.age from (values
  ('10 en un mes', '🏅', 'mes', 10, null::integer, interval '4 seconds'),
  ('Rey de 2', '👑', 'rey', 2, null, interval '3 seconds'),
  ('4 semanas', '🔥', 'semanas', 4, null, interval '2 seconds'),
  ('Primer 7B', '⛰️', 'grado', 1, 12, interval '1 second')
) as v(name, icon, kind, target, grade, age)
where not exists (select 1 from public.badge_defs d where d.name = v.name);
