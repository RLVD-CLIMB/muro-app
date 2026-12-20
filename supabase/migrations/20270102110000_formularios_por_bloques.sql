-- Formularios agrupados en bloques, y asignables ya al invitar.
alter table public.questionnaires add column folder text not null default ''
  check (folder = btrim(folder) and char_length(folder) <= 40 and private.clean_line(folder));
grant insert (folder), update (folder) on public.questionnaires to authenticated;

-- Con la invitación pendiente se puede dejar pedido, pero el entrenador no ve respuestas hasta que le acepten
drop policy "ver lo mío" on public.questionnaire_requests;
create policy "ver lo mío" on public.questionnaire_requests for select to authenticated
  using (client_id = (select auth.uid()) or (coach_id = (select auth.uid()) and (private.coaches(client_id)
    or (answered_at is null and exists (select 1 from public.coach_clients cc
      where cc.coach_id = questionnaire_requests.coach_id and cc.client_id = questionnaire_requests.client_id and cc.status = 'invitado')))));
drop policy "pedir a mis clientes" on public.questionnaire_requests;
create policy "pedir a mis clientes o invitados" on public.questionnaire_requests for insert to authenticated
  with check (coach_id = (select auth.uid()) and (select private.is_coach()) and exists (select 1 from public.coach_clients cc
    where cc.coach_id = questionnaire_requests.coach_id and cc.client_id = questionnaire_requests.client_id and cc.status in ('invitado', 'activo')));
