import { allRows } from './allRows.ts'
import { cleanChatMedia } from './chatMedia.ts'
import { clearRequestPhotos } from './siteRequests.ts'
import { supabase } from './supabase.ts'

export type Member = {
  id: string
  name: string
  isAdmin: boolean
  /** Sin cuenta: solo un nombre */
  isGeneric: boolean
  /** El administrador principal, el único que da y quita permisos */
  isOwner: boolean
  joinedAt: string
  firstName: string | null
  lastName: string | null
  nickname: string | null
  /** Bloques publicados */
  problems: number
  /** Roles de entrenamiento, que da el admin */
  isCoach: boolean
  isSelfCoached: boolean
}

export async function listMembers(): Promise<Member[]> {
  // Solo lo que se puede leer de los demás
  const profiles = await allRows((from, to) => supabase.from('profiles')
    .select('id, display_name, is_admin, is_generic, is_owner, created_at, first_name, last_name, nickname, is_coach, is_self_coached').order('id').range(from, to))
  const published = await allRows((from, to) => supabase.from('problems')
    .select('setter_id').eq('is_draft', false).order('id').range(from, to))
  const count = new Map<string, number>()
  for (const p of published) count.set(p.setter_id, (count.get(p.setter_id) ?? 0) + 1)
  return profiles
    .map((p) => ({ id: p.id, name: p.display_name, isAdmin: p.is_admin, isGeneric: p.is_generic, isOwner: p.is_owner, joinedAt: p.created_at, firstName: p.first_name ?? null, lastName: p.last_name ?? null, nickname: p.nickname ?? null, problems: count.get(p.id) ?? 0, isCoach: Boolean(p.is_coach), isSelfCoached: Boolean(p.is_self_coached) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'))
}

const KNOWN = [
  'Ese usuario no existe',
  'No se puede eliminar a un administrador',
  'Los bloques solo pueden pasar a un usuario genérico',
  'Elige el usuario genérico que se queda sus bloques',
  'El administrador principal no se puede cambiar',
  'Un usuario genérico no puede ser administrador',
  'La tuya se cambia desde tu perfil',
  'No puedes restablecer la contraseña de un administrador',
  'La contraseña debe tener entre 8 y 72 caracteres',
]

function check(error: { message: string } | null, otherwise: string) {
  if (error) throw new Error(KNOWN.find((m) => error.message.includes(m)) ?? otherwise)
}

/** Borra el usuario. Sus bloques publicados pasan a `heir`, un genérico; el resto de lo suyo desaparece. */
export async function deleteUser(id: string, heir: string | null): Promise<void> {
  const { error } = await supabase.rpc('delete_user', heir ? { u: id, heir } : { u: id })
  check(error, 'No se pudo eliminar el usuario')
  // La base no puede borrar archivos: las fotos del rocódromo que pidió se quitan aparte
  await clearRequestPhotos(id)
  void cleanChatMedia()
}

/** Un autor sin cuenta: nadie entra con él, solo guarda bloques. */
export async function createGenericUser(name: string): Promise<void> {
  const { error } = await supabase.rpc('create_generic_user', { name: name.trim() })
  check(error, 'No se pudo crear el usuario')
}

/** Contraseña provisional: al entrar con ella, tendrá que cambiarla. */
export async function resetPassword(id: string, password: string): Promise<void> {
  const { error } = await supabase.rpc('reset_password', { u: id, new_password: password })
  check(error, 'No se pudo restablecer la contraseña')
}

export async function setAdmin(id: string, value: boolean): Promise<void> {
  const { error } = await supabase.rpc('set_admin', { u: id, value })
  check(error, 'No se pudo cambiar el permiso')
}

export async function setTrainingRoles(id: string, coach: boolean, selfCoached: boolean): Promise<void> {
  const { error } = await supabase.rpc('set_training_roles', { u: id, coach, self_coached: selfCoached })
  check(error, 'No se pudo cambiar el rol')
}
