import { allRows } from './allRows.ts'
import { cached } from './offlineCache.ts'
import { clearRequestPhotos } from './siteRequests.ts'
import { wrongCode } from './sites.ts'
import { supabase, type Profile } from './supabase.ts'
import { BLOCKED_MESSAGE } from '../auth/tries.ts'

export class JoinError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'JoinError'
  }
}

export const INVALID_CODE_MESSAGE = 'Código de invitación no válido'

function toJoinError(message: string): JoinError {
  if (message.includes('Confirma tu email')) return new JoinError('Confirma tu email antes de unirte')
  return new JoinError(message.includes('Demasiados intentos') ? BLOCKED_MESSAGE : 'No se pudo comprobar el código')
}

export const getProfile = (userId: string): Promise<Profile | null> => cached(`perfil:${userId}`, () => fetchProfile(userId))

async function fetchProfile(userId: string): Promise<Profile | null> {
  const own = await supabase.rpc('my_profile')
  if (!own.error) return own.data?.[0] ?? null
  // shortcut: la base aún sin my_profile(); quitarlo cuando la 20270114110000 esté en la principal
  if (own.error.code !== 'PGRST202') throw own.error
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
  if (error) throw error
  return data
}

export const NICKNAME_TAKEN = 'Ese nombre de usuario ya está cogido. Prueba con otro.'

/** Si no se puede preguntar, pasa: la base tampoco deja repetirlo */
export async function nicknameTaken(nickname: string): Promise<boolean> {
  if (!nickname.trim()) return false
  const { data } = await supabase.rpc('nickname_free', { nick: nickname })
  return data === false
}

/** Se une al grupo con el código (que queda gastado). Lanza JoinError si el código no vale. */
export async function joinGroup(code: string, name: string, extra?: { last_name: string; nickname: string }): Promise<Profile> {
  if (await nicknameTaken(extra?.nickname ?? '')) throw new JoinError(NICKNAME_TAKEN)
  const { data, error } = await supabase.rpc('join_group', { code, name })
  if (error) throw toJoinError(error.message)
  // Con un código erróneo la base devuelve null (así cuenta el intento fallido)
  if (!data || !(data as Profile).id) throw new JoinError(await wrongCode(INVALID_CODE_MESSAGE))
  const profile = data as Profile
  // Ya está dentro: si el apellido o el usuario no se guardan, se pueden poner luego en el perfil
  if (extra && (extra.last_name || extra.nickname)) {
    await updateNames(profile.id, { first_name: name, ...extra }).catch(() => undefined)
  }
  return profile
}

/** Cuenta Gratis, sin código del grupo */
export async function openAccount(name: string, extra?: { last_name: string; nickname: string }): Promise<Profile> {
  if (await nicknameTaken(extra?.nickname ?? '')) throw new JoinError(NICKNAME_TAKEN)
  const { data, error } = await supabase.rpc('open_account', { name })
  if (error?.message.includes('Confirma tu email')) throw toJoinError(error.message)
  if (error?.message.includes('código de invitación')) throw new JoinError('Ahora mismo hace falta un código de invitación')
  if (error || !data) throw new JoinError('No se pudo crear la cuenta. Inténtalo de nuevo.')
  const profile = data as Profile
  if (extra && (extra.last_name || extra.nickname)) {
    await updateNames(profile.id, { first_name: name, ...extra }).catch(() => undefined)
  }
  return profile
}

/** Borra la cuenta de quien la pide: primero sus fotos y vídeos, que la base no puede borrar, y luego todo lo demás. */
export async function deleteMyAccount(userId: string): Promise<void> {
  const fail = () => new Error('No se pudo borrar la cuenta. Inténtalo de nuevo.')
  const sent = await allRows((from, to) => supabase.from('messages').select('attachments').eq('sender_id', userId).order('id').range(from, to))
  const mine = await allRows((from, to) => supabase.from('exercises').select('photo_path').eq('owner_id', userId).order('id').range(from, to))
  const files = {
    'chat-media': sent.flatMap((m) => ((m.attachments ?? []) as { path: string }[]).map((a) => a.path)),
    'exercise-photos': mine.flatMap((e) => (e.photo_path ? [e.photo_path] : [])),
  }
  for (const [bucket, paths] of Object.entries(files)) {
    if (paths.length && (await supabase.storage.from(bucket).remove(paths)).error) throw fail()
  }
  if (!(await clearRequestPhotos(userId))) throw fail()
  if ((await supabase.rpc('delete_my_account')).error) throw fail()
}

export type Names = { first_name: string; last_name: string; nickname: string }

/** Cambia nombre, apellido y apodo (lo que se enseña lo decide la base: el apodo o, si no hay, el nombre). Lanza si no se guarda. */
export async function updateNames(userId: string, names: Names): Promise<void> {
  const clean = (v: string) => (v.trim() === '' ? null : v.trim())
  const { data, error } = await supabase.from('profiles')
    .update({ first_name: clean(names.first_name), last_name: clean(names.last_name), nickname: clean(names.nickname) })
    .eq('id', userId).select('id')
  if (error?.code === '23505') throw new Error(NICKNAME_TAKEN)
  if (error || !data || data.length === 0) throw new Error('No se pudieron guardar los nombres')
}

/** Código de invitación. Solo lo puede leer el admin. */
export async function loadInviteCode(): Promise<string> {
  const { data, error } = await supabase.from('group_settings').select('invite_code').eq('id', 1).maybeSingle()
  if (error || !data) throw new Error('No se pudo leer el código')
  return data.invite_code
}

/** ¿Hace falta código para registrarse? Si no se puede preguntar, se pide: la base tampoco deja entrar sin él */
export async function codeRequired(): Promise<boolean> {
  const { data } = await supabase.rpc('code_required')
  return data !== false
}

/** Solo el administrador principal */
export async function setCodeRequired(value: boolean): Promise<void> {
  if ((await supabase.rpc('set_code_required', { value })).error) throw new Error('No se pudo guardar')
}

/** Pone un código nuevo (el anterior deja de valer) y devuelve el nuevo. Solo admin. */
export async function rotateInviteCode(): Promise<string> {
  const { data, error } = await supabase.rpc('rotate_invite_code')
  if (error || !data) throw new Error('No se pudo cambiar el código')
  return data
}
