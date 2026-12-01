import { allRows } from './allRows.ts'
import { supabase } from './supabase.ts'

export type Member = {
  id: string
  name: string
  isAdmin: boolean
  joinedAt: string
  /** Bloques publicados */
  problems: number
}

export async function listMembers(): Promise<Member[]> {
  const profiles = await allRows((from, to) => supabase.from('profiles')
    .select('id, display_name, is_admin, created_at').order('id').range(from, to))
  const published = await allRows((from, to) => supabase.from('problems')
    .select('setter_id').eq('is_draft', false).order('id').range(from, to))
  const count = new Map<string, number>()
  for (const p of published) count.set(p.setter_id, (count.get(p.setter_id) ?? 0) + 1)
  return profiles
    .map((p) => ({ id: p.id, name: p.display_name, isAdmin: p.is_admin, joinedAt: p.created_at, problems: count.get(p.id) ?? 0 }))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'))
}

const KNOWN = ['Ese usuario no existe', 'No se puede eliminar a un administrador']

/** Borra la cuenta. Sus bloques publicados pasan al admin; el resto de lo suyo desaparece. */
export async function deleteUser(id: string): Promise<void> {
  const { error } = await supabase.rpc('delete_user', { u: id })
  if (error) throw new Error(KNOWN.find((m) => error.message.includes(m)) ?? 'No se pudo eliminar el usuario')
}
