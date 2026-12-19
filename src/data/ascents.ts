import { allRows } from './allRows.ts'
import { supabase } from './supabase.ts'

export type Ascent = {
  id: string
  userId: string
  /** No quiere salir en el ranking ni como rey del bloque */
  hidden: boolean
  createdAt: string
  /** '' si no se puede leer su nombre */
  name: string
  /** AAAA-MM-DD */
  climbedOn: string
  stars: number
  grade: number
  /** null en las anteriores a los intentos */
  attempts: number | null
}

export type NewAscent = {
  problemId: string
  stars: number
  grade: number
  attempts: number
  /** AAAA-MM-DD; por defecto, hoy */
  climbedOn?: string
  note?: string
}

/** Motivos que da la base de datos y que se pueden enseñar tal cual */
const KNOWN_MESSAGES = ['La versión está archivada y es de solo lectura', 'Este bloque es un borrador', 'Hace falta la Básica para apuntar en esta pared']

/** Hoy en la hora del móvil: la fecha por defecto de la base es la de UTC. */
function today(): string {
  const d = new Date()
  const two = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`
}

/** Apunta una ascensión propia. La base actualiza las estadísticas del bloque. */
export async function logAscent(a: NewAscent): Promise<void> {
  const { error } = await supabase.from('ascents').insert({
    problem_id: a.problemId,
    stars: a.stars,
    grade: a.grade,
    attempts: a.attempts,
    climbed_on: a.climbedOn ?? today(),
    note: a.note?.trim() ?? '',
  })
  if (error) {
    throw new Error(KNOWN_MESSAGES.find((m) => error.message.includes(m)) ?? 'No se pudo apuntar la ascensión')
  }
}

/** Borra una ascensión propia. Si no se borra ninguna fila (no es suya o ya no existe), avisa. */
export async function deleteAscent(id: string): Promise<void> {
  const { data, error } = await supabase.from('ascents').delete().eq('id', id).select('id')
  if (error || !data || data.length === 0) throw new Error('No se pudo borrar la ascensión')
}

/** Quién ha hecho un bloque, lo más reciente primero. Solo lo pueden leer los miembros. */
export async function listAscents(problemId: string): Promise<Ascent[]> {
  const data = await allRows((from, to) => supabase
    .from('ascents')
    .select('id, user_id, climbed_on, created_at, stars, grade, attempts, profiles!ascents_user_id_fkey(display_name, hide_ranking)')
    .eq('problem_id', problemId)
    .order('climbed_on', { ascending: false })
    .order('created_at', { ascending: false })
    .order('id')
    .range(from, to))
  type Row = { id: string; user_id: string; climbed_on: string; created_at: string; stars: number; grade: number; attempts: number | null; profiles: { display_name: string; hide_ranking: boolean } | null }
  return (data as unknown as Row[]).map((r) => ({
    id: r.id,
    userId: r.user_id,
    name: r.profiles?.display_name ?? '',
    hidden: Boolean(r.profiles?.hide_ranking),
    createdAt: r.created_at,
    climbedOn: r.climbed_on,
    stars: r.stars,
    grade: r.grade,
    attempts: r.attempts,
  }))
}

export type MyAscent = {
  id: string
  problemId: string
  problemName: string
  /** AAAA-MM-DD */
  climbedOn: string
  stars: number
  /** El que propuso quien la hizo */
  grade: number
  attempts: number | null
  /** El del bloque: el de consenso si lo hay. Es el que cuenta para el nivel */
  problemGrade: number
}

/** Mis ascensiones, la más reciente primero. */
export async function listMyAscents(userId: string): Promise<MyAscent[]> {
  const data = await allRows((from, to) => supabase
    .from('ascents')
    .select('id, problem_id, climbed_on, stars, grade, attempts, problems!ascents_problem_id_fkey(name, setter_grade, consensus_grade)')
    .eq('user_id', userId)
    .order('climbed_on', { ascending: false })
    .order('created_at', { ascending: false })
    .order('id')
    .range(from, to))
  type Row = { id: string; problem_id: string; climbed_on: string; stars: number; grade: number; attempts: number | null; problems: { name: string; setter_grade: number; consensus_grade: number | null } | null }
  return (data as unknown as Row[]).map((r) => ({
    id: r.id,
    problemId: r.problem_id,
    problemName: r.problems?.name ?? '',
    problemGrade: r.problems?.consensus_grade ?? r.problems?.setter_grade ?? r.grade,
    climbedOn: r.climbed_on,
    stars: r.stars,
    grade: r.grade,
    attempts: r.attempts,
  }))
}
