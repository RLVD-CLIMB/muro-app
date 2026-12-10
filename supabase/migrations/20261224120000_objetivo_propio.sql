-- Un objetivo propio es una sesión con su nombre y un color elegido: se guarda como tipo «color-<tono>».
alter table public.plan_sessions
  drop constraint plan_sessions_kind_check,
  add constraint plan_sessions_kind_check check (
    kind in ('dedos', 'gimnasio', 'resistencia', 'maximos', 'movilidad', 'escalada', 'test', 'otro')
    or kind ~ '^color-(3[0-5][0-9]|[12][0-9]{2}|[1-9]?[0-9])$');
