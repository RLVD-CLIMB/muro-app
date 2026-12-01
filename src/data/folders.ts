import { allRows } from './allRows.ts'
import { supabase } from './supabase.ts'

export type Folder = { id: string; name: string; isFavorites: boolean; problemIds: string[] }

export class FolderError extends Error {}

const TAKEN = 'Ya tienes una carpeta con ese nombre'
const FULL = 'Has llegado al máximo de 20 carpetas'
const GENERIC = 'No se pudo guardar'

/** Por qué no vale ese nombre, o null. La base lo vuelve a comprobar. */
export function folderNameError(name: string, others: string[]): string | null {
  const clean = name.trim()
  const lower = clean.toLowerCase()
  if (clean.length < 1 || [...clean].length > 40) return 'El nombre tiene entre 1 y 40 caracteres'
  if (lower === 'favoritos' || lower === 'borradores') return 'Ese nombre está reservado'
  return others.some((o) => o.toLowerCase() === lower) ? TAKEN : null
}

function fail(error: { code?: string; message: string }): never {
  throw new FolderError(error.code === '23505' ? TAKEN : error.message.includes(FULL) ? FULL : GENERIC)
}

type Row = { id: string; name: string; is_favorites: boolean; folder_problems: { problem_id: string }[] | null }
const toFolder = (r: Row): Folder => ({
  id: r.id, name: r.name, isFavorites: r.is_favorites, problemIds: (r.folder_problems ?? []).map((p) => p.problem_id),
})

const WITH_PROBLEMS = 'id, name, is_favorites, folder_problems(problem_id)'

/** Mis carpetas (la base solo deja ver las propias): Favoritos primero y luego por nombre. */
export async function listFolders(): Promise<Folder[]> {
  const rows = await allRows((from, to) => supabase.from('folders').select(WITH_PROBLEMS).order('id').range(from, to))
  return (rows as unknown as Row[]).map(toFolder)
    .sort((a, b) => Number(b.isFavorites) - Number(a.isFavorites) || a.name.localeCompare(b.name, 'es'))
}

export async function createFolder(name: string): Promise<Folder> {
  const { data, error } = await supabase.from('folders').insert({ name: name.trim() }).select(WITH_PROBLEMS).single()
  if (error) fail(error)
  return toFolder(data as unknown as Row)
}

/** La de favoritos nace la primera vez que se usa; si ya está, se devuelve. */
export async function createFavorites(): Promise<Folder> {
  const { data, error } = await supabase.from('folders').insert({ name: 'Favoritos', is_favorites: true })
    .select(WITH_PROBLEMS).single()
  if (!error) return toFolder(data as unknown as Row)
  if (error.code === '23505') {
    const existing = (await listFolders()).find((f) => f.isFavorites)
    if (existing) return existing
  }
  fail(error)
}

export async function renameFolder(id: string, name: string): Promise<void> {
  const { error } = await supabase.from('folders').update({ name: name.trim() }).eq('id', id)
  if (error) fail(error)
}

export async function deleteFolder(id: string): Promise<void> {
  const { error } = await supabase.from('folders').delete().eq('id', id)
  if (error) fail(error)
}

export async function addToFolder(folderId: string, problemId: string): Promise<void> {
  const { error } = await supabase.from('folder_problems').insert({ folder_id: folderId, problem_id: problemId })
  // Ya estaba: es lo que se quería
  if (error && error.code !== '23505') fail(error)
}

export async function removeFromFolder(folderId: string, problemId: string): Promise<void> {
  const { error } = await supabase.from('folder_problems').delete().eq('folder_id', folderId).eq('problem_id', problemId)
  if (error) fail(error)
}
