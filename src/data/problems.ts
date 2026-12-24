import type { HoldRole } from '../lib/roles.ts'
import { allRows } from './allRows.ts'
import { cached, copies } from './offlineCache.ts'
import { supabase } from './supabase.ts'
import type { Database } from './types.ts'

export type ProblemRow = Database['public']['Tables']['problems']['Row']
export type FeetRule = 'marked' | 'free'

export type ProblemInput = {
  id?: string
  name: string
  setterGrade: number
  description: string
  feetRule: FeetRule
  /** true = prohibido compartir presa */
  noSharing: boolean
  holds: { holdId: string; role: HoldRole }[]
  /** true = borrador: solo lo ve su autor y puede estar a medias */
  draft: boolean
}

export type ProblemWithHolds = ProblemRow & { roles: Record<string, HoldRole> }
/** Bloque de la lista o del detalle: con el nombre de su autor ('' si lo tiene oculto) */
export type ProblemListItem = ProblemWithHolds & { setterName: string }

type ListRow = ProblemRow & {
  problem_holds: { hold_id: string; role: HoldRole }[] | null
  profiles: { display_name: string } | null
}

export class ProblemSaveError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ProblemSaveError'
  }
}

/** Motivos que da la base de datos y que se pueden enseñar tal cual */
const KNOWN_MESSAGES = [
  'Ponle nombre',
  'Marca al menos una presa de salida',
  'Marca al menos una presa de top',
  'No hay ninguna pared activa',
  'Solo el autor o el admin pueden editar este bloque',
  'Este bloque ya tiene ascensiones',
  'Hace falta la Básica para crear bloques',
]

/** Guarda el bloque y sus presas de una vez (todo o nada), publicado o como borrador. Devuelve su id. */
export async function saveProblem(p: ProblemInput): Promise<string> {
  const { data, error } = await supabase.rpc('save_problem', {
    p_id: p.id ?? null,
    p_name: p.name.trim(),
    p_setter_grade: p.setterGrade,
    p_description: p.description.trim(),
    p_feet_rule: p.feetRule,
    p_holds: p.holds.map((h) => ({ hold_id: h.holdId, role: h.role })),
    p_draft: p.draft,
    // Solo se envía si se prohíbe: por defecto se puede compartir
    ...(p.noSharing ? { p_no_sharing: true } : {}),
  } as never)
  if (error) {
    // La pared se ha sustituido mientras se marcaba el bloque
    if (error.message.includes('La versión está archivada')) throw new ProblemSaveError('El muro ha cambiado: en esta pared ya no se pueden añadir bloques. Vuelve a entrar en Crear.')
    const known = KNOWN_MESSAGES.find((m) => error.message.includes(m))
    throw new ProblemSaveError(known ?? 'No se pudo guardar el bloque')
  }
  return data as string
}

/** Borra un bloque, aunque tenga ascensiones. La base solo deja a su autor y al admin. */
export async function deleteProblem(id: string): Promise<void> {
  const { error } = await supabase.rpc('delete_problem', { p: id })
  if (error) throw new Error('No se pudo borrar el bloque')
}

/** Repeticiones de un bloque ahora mismo (las de la lista pueden haber quedado viejas). */
export async function problemRepeats(id: string): Promise<number> {
  const { data, error } = await supabase.from('problems').select('repeats').eq('id', id).maybeSingle()
  if (error || !data) throw new Error('No se pudo consultar el bloque')
  return data.repeats
}

const WITH_HOLDS_AND_SETTER = '*, problem_holds(hold_id, role), profiles!problems_setter_id_fkey(display_name)'

function toItem({ problem_holds: holds, profiles, ...row }: ListRow): ProblemListItem {
  return {
    ...row,
    roles: Object.fromEntries((holds ?? []).map((h) => [h.hold_id, h.role])),
    setterName: profiles?.display_name ?? '',
  }
}

export const loadProblem = (id: string): Promise<ProblemListItem | null> => cached(`bloque:${id}`, () => fetchProblem(id), () => copies<ProblemListItem[]>('bloques:').flat().find((p) => p.id === id))

async function fetchProblem(id: string): Promise<ProblemListItem | null> {
  const { data, error } = await supabase.from('problems').select(WITH_HOLDS_AND_SETTER).eq('id', id).maybeSingle()
  if (error) throw error
  return data ? toItem(data as unknown as ListRow) : null
}

/** Bloques de una versión. La base solo deja ver los borradores a su autor. */
export const listProblems = (versionId: string): Promise<ProblemListItem[]> => cached(`bloques:${versionId}`, () => fetchProblems(versionId))

async function fetchProblems(versionId: string): Promise<ProblemListItem[]> {
  const data = await allRows((from, to) => supabase.from('problems').select(WITH_HOLDS_AND_SETTER)
    .eq('version_id', versionId).order('id').range(from, to))
  return (data as unknown as ListRow[]).map(toItem)
}

/** Ids de los bloques que el usuario ya ha subido */
export async function myAscentIds(userId: string): Promise<Set<string>> {
  const data = await allRows((from, to) => supabase.from('ascents').select('problem_id')
    .eq('user_id', userId).order('id').range(from, to))
  return new Set(data.map((a) => a.problem_id))
}

export type MyDraft = {
  id: string
  name: string
  /** Solo los de la pared activa se pueden editar */
  editable: boolean
  wallName: string
}

/** Todos mis borradores, de cualquier pared, el más reciente primero. */
export async function listMyDrafts(userId: string): Promise<MyDraft[]> {
  const data = await allRows((from, to) => supabase.from('problems').select('id, name, wall_versions(name, is_active)')
    .eq('setter_id', userId).eq('is_draft', true).order('updated_at', { ascending: false }).order('id').range(from, to))
  type Row = { id: string; name: string; wall_versions: { name: string; is_active: boolean } | null }
  return (data as unknown as Row[]).map((r) => ({
    id: r.id, name: r.name, editable: Boolean(r.wall_versions?.is_active), wallName: r.wall_versions?.name ?? '',
  }))
}
