import type { SupabaseClient } from '@supabase/supabase-js'
import type { ClimbLog } from '../lib/climbing.ts'
import type { Past } from '../lib/review.ts'
import type { Answers } from '../lib/onboarding.ts'
import { unreadMessages, type Read } from '../lib/training.ts'
import type { PlanBlock, PlanSession, Prescription, SessionLogRef, SetDone, WallProblem } from '../lib/training.ts'
import { allRows, PAGE_SIZE } from './allRows.ts'
import { cached } from './offlineCache.ts'
import type { Attachment } from './chatMedia.ts'
import { supabase } from './supabase.ts'

// shortcut: tablas de entrenamiento sin tipos generados hasta aplicar la migración; tras `npm run db:types`, usar `supabase` tipado
const db = () => supabase as unknown as SupabaseClient

export class TrainingError extends Error {}

const KNOWN = [
  'Solo un entrenador invita clientes', 'Ese miembro no existe', 'Has llegado al máximo',
  'No tienes ninguna invitación de ese entrenador', 'No hay relación de entrenamiento entre vosotros', 'Ese plan no es tuyo',
]
function check(error: { message: string; code?: string } | null, otherwise = 'No se pudo guardar') {
  if (!error) return
  // El original va dentro: la cola sin cobertura distingue si fue la red o la base
  if (error.code === '23503') throw new TrainingError('Está en uso: quítalo antes de los planes o registros que lo usan', { cause: error })
  throw new TrainingError(KNOWN.find((m) => error.message.includes(m)) ?? otherwise, { cause: error })
}
/** Todas las filas visibles de la tabla, con un filtro opcional: igual a un valor o dentro de una lista.
 * `order` es la clave única de la tabla (las tandas la necesitan): `id`, o la compuesta si no tiene. */
const rows = <T>(table: string, cols = '*', where?: { col: string; is?: unknown; in?: unknown[] }, order = ['id']): Promise<T[]> =>
  cached(`entreno:${table}:${cols}:${JSON.stringify(where)}:${order}`, () => fetchRows<T>(table, cols, where, order))
async function fetchRows<T>(table: string, cols: string, where: { col: string; is?: unknown; in?: unknown[] } | undefined, order: string[]): Promise<T[]> {
  return (await allRows((from, to) => {
    let q = db().from(table).select(cols)
    if (where?.in) q = q.in(where.col, where.in)
    else if (where) q = q.eq(where.col, where.is)
    for (const col of order) q = q.order(col)
    return q.range(from, to)
  })) as T[]
}

// ───────── Clientes y grupos

export type Link = { coach_id: string; client_id: string; status: 'invitado' | 'activo' | 'terminado'; created_at: string; goal?: string }
export type Group = { id: string; coach_id: string; name: string; members: string[] }

/** Qué quiere conseguir un cliente; lo escribe su entrenador. */
export async function setClientGoal(coach: string, client: string, goal: string) {
  check((await db().from('coach_clients').update({ goal: goal.trim() }).eq('coach_id', coach).eq('client_id', client)).error, 'No se pudo guardar el objetivo')
}
export const listLinks = () => rows<Link>('coach_clients', '*', undefined, ['coach_id', 'client_id'])

/** El nivel que ha indicado cada cliente. Sin él se sigue: es un dato de ayuda */
export async function clientLevels(): Promise<Map<string, string | null>> {
  const { data } = await supabase.rpc('client_levels')
  return new Map((data ?? []).map((r) => [r.id, r.climb_level]))
}

export async function listGroups(): Promise<Group[]> {
  const [groups, members] = await Promise.all([
    rows<Omit<Group, 'members'>>('training_groups'),
    rows<{ group_id: string; client_id: string }>('training_group_members', '*', undefined, ['group_id', 'client_id']),
  ])
  return groups.map((g) => ({ ...g, members: members.filter((m) => m.group_id === g.id).map((m) => m.client_id) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'))
}

export async function inviteClient(client: string) {
  check((await db().rpc('invite_client', { client })).error, 'No se pudo invitar')
}
export async function respondInvite(coach: string, accept: boolean) {
  check((await db().rpc('respond_invite', { coach, accept })).error)
}
export async function endCoaching(other: string) {
  check((await db().rpc('end_coaching', { other })).error)
}
export async function createGroup(name: string) {
  check((await db().from('training_groups').insert({ name: name.trim() })).error)
}
export async function renameGroup(id: string, name: string) {
  check((await db().from('training_groups').update({ name: name.trim() }).eq('id', id)).error)
}
export async function deleteGroup(id: string) {
  check((await db().from('training_groups').delete().eq('id', id)).error, 'No se pudo borrar')
}
export async function addToGroup(group_id: string, client_id: string) {
  check((await db().from('training_group_members').insert({ group_id, client_id })).error)
}
export async function removeFromGroup(group_id: string, client_id: string) {
  check((await db().from('training_group_members').delete().eq('group_id', group_id).eq('client_id', client_id)).error)
}

// ───────── Ejercicios

export type Exercise = {
  id: string; owner_id: string | null; name: string; category: string; description: string
  photo_path: string | null; video_url: string | null; measure: string; is_test: boolean
  evidence: string; min_level: string | null; capacity?: string | null
}
/** Lo que edita el entrenador; la evidencia y el nivel mínimo solo vienen de la biblioteca base. */
export type ExerciseInput = Omit<Exercise, 'id' | 'owner_id' | 'evidence' | 'min_level' | 'capacity'>

export const listExercises = async () =>
  (await rows<Exercise>('exercises')).sort((a, b) => a.name.localeCompare(b.name, 'es'))

/** Los ejercicios de tus planes, uno por cada vez que salen, para saber cuáles usas más. */
export async function listUsedExercises(): Promise<string[]> {
  // shortcut: solo 1.000 filas; con más es una muestra al azar (el id lo es), suficiente para ordenar. Contar en la base si se nota.
  const { data, error } = await db().from('session_exercises').select('exercise_id').order('id').range(0, PAGE_SIZE - 1)
  check(error, 'No se pudieron leer tus ejercicios')
  return (data as { exercise_id: string }[]).map((e) => e.exercise_id)
}

export async function saveExercise(input: ExerciseInput, id?: string): Promise<Exercise> {
  const clean = { ...input, name: input.name.trim(), description: input.description.trim(), video_url: input.video_url?.trim() || null }
  const q = id ? db().from('exercises').update(clean).eq('id', id) : db().from('exercises').insert(clean)
  const { data, error } = await q.select().single()
  check(error)
  return data as Exercise
}
export async function deleteExercise(id: string) {
  check((await db().from('exercises').delete().eq('id', id)).error, 'No se pudo borrar')
}

const PHOTOS = 'exercise-photos'
export async function uploadExercisePhoto(userId: string, file: Blob): Promise<string> {
  const path = `${userId}/${crypto.randomUUID()}.${file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'}`
  const { error } = await supabase.storage.from(PHOTOS).upload(path, file, { contentType: file.type })
  check(error, 'No se pudo subir la foto')
  return path
}
export const exercisePhotoUrl = (path: string) => supabase.storage.from(PHOTOS).getPublicUrl(path).data.publicUrl

// ───────── Planes

export type Plan = {
  id: string; owner_id: string; name: string; start_date: string; client_id: string | null; group_id: string | null
  parent_plan_id: string | null; notes: string
}
export type SessionExercise = Prescription & {
  id: string; session_id: string; position: number; exercise_id: string; test_exercise_id: string | null
  problem_ids: string[]; notes: string; section: string
}
export type PlanDetail = { plan: Plan; blocks: PlanBlock[]; sessions: (PlanSession & { notes: string })[]; exercises: SessionExercise[] }

export const listPlans = async () => (await rows<Plan>('plans')).sort((a, b) => b.start_date.localeCompare(a.start_date))

export async function getPlan(id: string): Promise<PlanDetail | null> {
  const plan = (await rows<Plan>('plans', '*', { col: 'id', is: id }))[0]
  if (!plan) return null
  const blocks = await rows<PlanBlock>('plan_blocks', '*', { col: 'plan_id', is: id })
  const ids = blocks.map((b) => b.id)
  const sessions = ids.length ? await rows<PlanDetail['sessions'][number]>('plan_sessions', '*', { col: 'block_id', in: ids }) : []
  const sIds = sessions.map((s) => s.id)
  const exercises = sIds.length ? await rows<SessionExercise>('session_exercises', '*', { col: 'session_id', in: sIds }) : []
  return {
    plan,
    blocks: blocks.sort((a, b) => a.position - b.position),
    sessions: sessions.sort((a, b) => a.weekday - b.weekday || a.position - b.position),
    exercises: exercises.sort((a, b) => a.position - b.position),
  }
}

/** Las fases de todos los planes que ves: con ellas se sabe cuándo acaba cada uno. */
export const listPlanBlocks = () => rows<PlanBlock & { plan_id: string }>('plan_blocks', '*', undefined, ['position', 'id'])
/** Qué se hace cada día en esas fases, para dibujar su semana. */
export const listWeekKinds = (blocks: string[]) => blocks.length
  ? rows<{ block_id: string; week: number | null; weekday: number; kind: string }>('plan_sessions', 'block_id,week,weekday,kind', { col: 'block_id', in: blocks }, ['position', 'id'])
  : Promise.resolve([])

type PlanInput = Pick<Plan, 'name' | 'start_date' | 'client_id' | 'group_id'> & { notes?: string }
export async function savePlan(input: PlanInput, id?: string): Promise<Plan> {
  const clean = { ...input, name: input.name.trim() }
  const q = id ? db().from('plans').update(clean).eq('id', id) : db().from('plans').insert(clean)
  const { data, error } = await q.select().single()
  check(error)
  return data as Plan
}
export async function deletePlan(id: string) {
  check((await db().from('plans').delete().eq('id', id)).error, 'No se pudo borrar')
}
/** Copia el plan: para asignar una plantilla o personalizar el de un grupo. */
export async function copyPlan(p: string, to: { client?: string; group?: string }, start?: string): Promise<string> {
  const { data, error } = await db().rpc('copy_plan', { p, to_client: to.client ?? null, to_group: to.group ?? null, start: start ?? null })
  check(error, 'No se pudo copiar el plan')
  return data as string
}

// Bloques de entrenamiento, sesiones y ejercicios de sesión: alta, cambio y baja iguales
async function put<T>(table: string, values: object, id?: string): Promise<T> {
  const q = id ? db().from(table).update(values).eq('id', id) : db().from(table).insert(values)
  const { data, error } = await q.select().single()
  check(error)
  return data as T
}
async function remove(table: string, id: string) {
  check((await db().from(table).delete().eq('id', id)).error, 'No se pudo borrar')
}
export const saveBlock = (v: Partial<PlanBlock> & { plan_id?: string }, id?: string) => put<PlanBlock>('plan_blocks', v, id)
export const deleteBlock = (id: string) => remove('plan_blocks', id)
export const saveSession = (v: Partial<PlanSession> & { notes?: string }, id?: string) => put<PlanSession>('plan_sessions', v, id)
export const deleteSession = (id: string) => remove('plan_sessions', id)
export const saveSessionExercise = (v: Partial<SessionExercise>, id?: string) => put<SessionExercise>('session_exercises', v, id)
export const deleteSessionExercise = (id: string) => remove('session_exercises', id)

// ───────── Registro del entrenado

export type SessionLog = SessionLogRef & {
  id: string; plan_id: string | null; scheduled_date: string | null; rpe: number | null; comment: string
}
export type ExerciseLog = {
  id: string; client_id: string; session_log_id: string | null; session_exercise_id: string | null; exercise_id: string
  date: string; value: number | null; rpe: number | null; note: string
  /** Canto (mm) de una marca de colgado; null = 20 mm */
  edge_mm?: number | null
  /** Carácter de esfuerzo apuntado serie a serie */
  sets_done?: SetDone[]
}

export const listSessionLogs = (clientId: string) => rows<SessionLog>('session_logs', '*', { col: 'client_id', is: clientId })
export const listExerciseLogs = (clientId: string) => rows<ExerciseLog>('exercise_logs', '*', { col: 'client_id', is: clientId })

export type SessionLogInput = Pick<SessionLog, 'plan_id' | 'plan_session_id' | 'week' | 'scheduled_date' | 'date' | 'done'> & Partial<Pick<SessionLog, 'rpe' | 'comment' | 'partial'>>
/** Guarda el día al que se mueve una sesión, o la cambia; `id` si ya estaba apuntada. */
export const saveSessionLog = (v: SessionLogInput, id?: string) => put<SessionLog>('session_logs', v, id)
/** El entrenador pasa a otro día una sesión sin hacer de su cliente. */
export async function moveClientSession(client: string, session: string, week: number, target: string) {
  check((await db().rpc('move_session', { client, session, w: week, target })).error, 'No se pudo mover la sesión')
}
/** Guarda una sesión entrenada. Solo hay una por sesión y semana del plan: volver a mandarla no la duplica. */
export async function saveDoneSession(v: SessionLogInput): Promise<SessionLog> {
  const { data, error } = await db().from('session_logs').upsert(v, { onConflict: 'client_id,plan_session_id,week' }).select().single()
  check(error, 'No se pudo guardar la sesión')
  return data as SessionLog
}
export const saveExerciseLog = (v: Omit<ExerciseLog, 'id' | 'client_id'> & { id?: string }) => put<ExerciseLog>('exercise_logs', v)
/** Borra las marcas de una sesión apuntada, para volver a guardarlas sin duplicar. */
export async function deleteSessionMarks(sessionLogId: string) {
  check((await db().from('exercise_logs').delete().eq('session_log_id', sessionLogId)).error, 'No se pudo guardar la sesión')
}

/** Las sesiones apuntadas de varios clientes (actividad del entrenador). */
export const listClientsSessionLogs = (clients: string[]) =>
  clients.length ? rows<SessionLog & { client_id: string }>('session_logs', '*', { col: 'client_id', in: clients }) : Promise.resolve([])
/** Título de cada sesión de plan, por id. */
export async function sessionTitles(ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map()
  const list = await rows<{ id: string; title: string }>('plan_sessions', 'id,title', { col: 'id', in: [...new Set(ids)] })
  return new Map(list.map((s) => [s.id, s.title]))
}

// ───────── Días de escalada y cuestionario

export const listClimbLogs = async (client: string) =>
  (await rows<ClimbLog>('climb_logs', '*', { col: 'client_id', is: client })).sort((a, b) => b.date.localeCompare(a.date))
export async function saveClimbLog(log: Omit<ClimbLog, 'id' | 'client_id'>) {
  check((await db().from('climb_logs').insert(log)).error)
}
export async function deleteClimbLog(id: string) {
  check((await db().from('climb_logs').delete().eq('id', id)).error, 'No se pudo borrar')
}

/** Lo que contestó en el cuestionario y qué plan salió de ahí. Solo lo ve su dueño. */
export type Athlete = { answers: Answers; planId: string; weekend?: string; monday?: string; reviewed?: string; history?: Past[] }
export const getAthlete = async () => (await rows<{ data: Athlete }>('athlete_profiles', 'data', undefined, ['user_id']))[0]?.data ?? null
export async function saveAthlete(data: Athlete) {
  check((await db().from('athlete_profiles').upsert({ data, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })).error)
}

// ───────── Chat entre entrenador y cliente

export type Message = {
  id: string; coach_id: string; client_id: string; sender_id: string; session_log_id: string | null; body: string; attachments?: Attachment[]; created_at: string
}
const MESSAGE_COLS = 'id,coach_id,client_id,sender_id,session_log_id,body,attachments,created_at'

export const listMessages = (coach: string, client: string): Promise<Message[]> =>
  cached(`mensajes:${coach}:${client}`, () => fetchMessages(coach, client))
async function fetchMessages(coach: string, client: string): Promise<Message[]> {
  const list = await allRows((from, to) => db().from('messages').select(MESSAGE_COLS)
    .eq('coach_id', coach).eq('client_id', client).order('created_at').order('id').range(from, to))
  return list as Message[]
}
export async function sendMessage(coach: string, client: string, body: string, sessionLog?: string | null, attachments: Attachment[] = []): Promise<Message> {
  const { data, error } = await db().from('messages')
    .insert({ coach_id: coach, client_id: client, body: body.trim(), session_log_id: sessionLog ?? null, ...(attachments.length && { attachments }) }).select(MESSAGE_COLS).single()
  check(error, 'No se pudo enviar el mensaje')
  return data as Message
}
/** Lo último hablado con mis clientes, lo más nuevo primero (para la lista de conversaciones). */
export async function listRecentMessages(coach: string): Promise<Message[]> {
  const { data, error } = await db().from('messages').select(MESSAGE_COLS).eq('coach_id', coach).order('created_at', { ascending: false }).limit(500)
  if (error) throw error
  return data as Message[]
}
/** Los mensajes que me han escrito y aún no he leído, del más nuevo al más viejo. */
export async function listUnread(): Promise<Message[]> {
  const me = (await supabase.auth.getSession()).data.session?.user.id
  if (!me) return []
  const [messages, reads, links] = await Promise.all([
    db().from('messages').select(MESSAGE_COLS).neq('sender_id', me).order('created_at', { ascending: false }).limit(100),
    db().from('message_reads').select('coach_id,client_id,read_at'),
    db().from('coach_clients').select('coach_id,client_id').eq('status', 'activo'),
  ])
  if (messages.error || reads.error || links.error) return []
  return unreadMessages(messages.data as Message[], reads.data as Read[], links.data as { coach_id: string; client_id: string }[])
}
export async function markRead(coach: string, client: string, upTo: string) {
  check((await db().from('message_reads').upsert({ coach_id: coach, client_id: client, read_at: upTo }, { onConflict: 'user_id,coach_id,client_id' })).error,
    'No se pudo marcar como leído')
}
/** Mensajes nuevos en vivo (Realtime, con las mismas reglas de lectura). Devuelve cómo dejar de escuchar. */
export function watchMessages(coach: string, client: string, onNew: (m: Message) => void): () => void {
  const channel = db().channel(`chat:${coach}:${client}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `client_id=eq.${client}` },
      (p: { new: Message }) => { if (p.new.coach_id === coach) onNew(p.new) })
    .subscribe()
  return () => { db().removeChannel(channel) }
}

// ───────── Enlace con el muro y permiso de datos

/** Bloques publicados de la pared activa, con su grado (el de consenso si lo hay). */
export const listWallProblems = (): Promise<WallProblem[]> => cached('entreno:bloques', fetchWallProblems)
async function fetchWallProblems(): Promise<WallProblem[]> {
  const { data: walls, error } = await supabase.from('wall_versions').select('id').eq('is_active', true)
  if (error) throw error
  if (!walls?.length) return []
  const list = await allRows((from, to) => supabase.from('problems').select('id,name,setter_grade,consensus_grade')
    .in('version_id', walls.map((w) => w.id)).eq('is_draft', false).order('id').range(from, to))
  return list.map((p) => ({ id: p.id, name: p.name, grade: Math.round(p.consensus_grade ?? p.setter_grade) }))
    .sort((a, b) => a.grade - b.grade || a.name.localeCompare(b.name, 'es'))
}

/** Permiso para usar sus entrenamientos de forma anónima: se da o se quita en cualquier momento. */
export async function setTrainingConsent(userId: string, on: boolean) {
  const { error } = await supabase.from('profiles').update({ training_consent_at: on ? new Date().toISOString() : null, training_consent_asked_at: new Date().toISOString() }).eq('id', userId)
  check(error, 'No se pudo guardar el permiso')
}

/** Nivel que cada uno indica de sí mismo (orienta los avisos de ejercicios exigentes). */
export async function setClimbLevel(userId: string, level: string | null) {
  check((await supabase.from('profiles').update({ climb_level: level }).eq('id', userId)).error, 'No se pudo guardar el nivel')
}
