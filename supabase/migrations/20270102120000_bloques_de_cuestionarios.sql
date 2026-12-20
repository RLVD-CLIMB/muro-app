-- Los bloques de cuestionarios del entrenador se guardan aunque estén vacíos.
create table public.questionnaire_folders (
  coach_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 40 and private.clean_line(name)),
  primary key (coach_id, name)
);
create trigger questionnaire_folders_limit before insert on public.questionnaire_folders
for each row execute function private.limit_rows('coach_id', '30');
alter table public.questionnaire_folders enable row level security;
revoke all on public.questionnaire_folders from anon, authenticated;
grant select, delete on public.questionnaire_folders to authenticated;
grant insert (name) on public.questionnaire_folders to authenticated;
create policy "solo mis bloques" on public.questionnaire_folders for all to authenticated
  using (coach_id = (select auth.uid()) and (select private.is_coach()))
  with check (coach_id = (select auth.uid()) and (select private.is_coach()));
