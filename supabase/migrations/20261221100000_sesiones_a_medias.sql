-- Una sesión se puede dejar a medias y retomar: se guarda lo apuntado y queda marcada, sin darla por hecha
alter table public.session_logs
  add column partial boolean not null default false,
  add constraint session_logs_partial_not_done check (not (done and partial));
