-- Intentos de cada ascensión: 1 = flash, 10 = «10 o más».
-- Puede ser null: las ascensiones de antes no lo tienen. La app lo pide siempre al apuntar.
alter table public.ascents add column attempts smallint check (attempts between 1 and 10);
comment on column public.ascents.attempts is '1 = flash; 10 = 10 o más; null en las ascensiones anteriores a los intentos';
