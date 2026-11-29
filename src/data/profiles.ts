import { supabase, type Profile } from './supabase.ts'

export class JoinError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'JoinError'
  }
}

export const INVALID_CODE_MESSAGE = 'Código de invitación no válido'
export const TOO_MANY_ATTEMPTS_MESSAGE = 'Demasiados intentos, prueba más tarde'

function toJoinError(message: string): JoinError {
  return new JoinError(message.includes('Demasiados intentos') ? TOO_MANY_ATTEMPTS_MESSAGE : 'No se pudo comprobar el código')
}

export async function getProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
  if (error) throw error
  return data
}

/** Comprueba el código de invitación sin gastarlo. Lanza JoinError si hay demasiados intentos. */
export async function checkInviteCode(code: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('check_invite_code', { code })
  if (error) throw toJoinError(error.message)
  return data === true
}

/** Se une al grupo con el código (que queda gastado). Lanza JoinError si el código no vale. */
export async function joinGroup(code: string, name: string): Promise<Profile> {
  const { data, error } = await supabase.rpc('join_group', { code, name })
  if (error) throw toJoinError(error.message)
  // Con un código erróneo la base devuelve null (así cuenta el intento fallido)
  if (!data || !(data as Profile).id) throw new JoinError(INVALID_CODE_MESSAGE)
  return data as Profile
}
