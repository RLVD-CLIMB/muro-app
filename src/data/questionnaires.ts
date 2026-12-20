import type { SupabaseClient } from '@supabase/supabase-js'
import type { Block, CoachAnswers } from '../lib/questionnaire.ts'
import { TrainingError } from './training.ts'
import { supabase } from './supabase.ts'

// shortcut: tablas sin tipos generados; tras `npm run db:types`, usar `supabase` tipado
const db = () => supabase as unknown as SupabaseClient
const check = (error: unknown, message = 'No se pudo guardar') => { if (error) throw new TrainingError(message) }

/** `folder`: el bloque donde lo guarda el entrenador (Iniciación…); '' si ninguno. */
export type Questionnaire = { id: string; name: string; folder: string; blocks: Block[] }
type Draft = Omit<Questionnaire, 'id'>
export type QRequest = {
  id: string; coach_id: string; client_id: string; name: string; blocks: Block[]
  answers: CoachAnswers | null; sent_at: string; answered_at: string | null
}
const REQUEST_COLS = 'id,coach_id,client_id,name,blocks,answers,sent_at,answered_at'

export async function listQuestionnaires(): Promise<Questionnaire[]> {
  const { data, error } = await db().from('questionnaires').select('id,name,folder,blocks').order('name')
  check(error, 'No se pudieron cargar los cuestionarios')
  return (data ?? []) as Questionnaire[]
}
export async function saveQuestionnaire(q: Draft, id?: string) {
  const table = db().from('questionnaires')
  const { error } = id ? await table.update({ ...q, updated_at: new Date().toISOString() }).eq('id', id) : await table.insert(q)
  check(error)
}
export async function deleteQuestionnaire(id: string) {
  check((await db().from('questionnaires').delete().eq('id', id)).error, 'No se pudo borrar')
}
/** Las peticiones de un cliente, la más nueva primero. */
export async function listRequests(client: string): Promise<QRequest[]> {
  const { data, error } = await db().from('questionnaire_requests').select(REQUEST_COLS).eq('client_id', client).order('sent_at', { ascending: false })
  check(error, 'No se pudieron cargar los cuestionarios')
  return (data ?? []) as QRequest[]
}
export async function sendRequest(client: string, q: Pick<Draft, 'name' | 'blocks'>) {
  check((await db().from('questionnaire_requests').insert({ client_id: client, name: q.name, blocks: q.blocks })).error, 'No se pudo enviar')
}
export async function answerRequest(id: string, answers: CoachAnswers) {
  check((await db().from('questionnaire_requests').update({ answers, answered_at: new Date().toISOString() }).eq('id', id)).error, 'No se pudieron enviar las respuestas')
}
export async function deleteRequest(id: string) {
  check((await db().from('questionnaire_requests').delete().eq('id', id)).error, 'No se pudo borrar')
}

/** Bloques creados por el entrenador, tengan o no cuestionarios. */
export async function listFolders(): Promise<string[]> {
  const { data, error } = await db().from('questionnaire_folders').select('name').order('name')
  check(error, 'No se pudieron cargar los cuestionarios')
  return ((data ?? []) as { name: string }[]).map((f) => f.name)
}
export async function addFolder(name: string) {
  check((await db().from('questionnaire_folders').insert({ name })).error, 'No se pudo crear el bloque')
}
export async function removeFolder(name: string) {
  check((await db().from('questionnaire_folders').delete().eq('name', name)).error, 'No se pudo quitar el bloque')
}
