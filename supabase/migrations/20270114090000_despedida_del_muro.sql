-- Último día de la pared, si se sabe: lo pone el administrador (la política de cambio de paredes ya es solo suya).
-- No desactiva nada: solo sirve para avisar y enseñar la despedida.
alter table public.wall_versions add column ends_on date;
