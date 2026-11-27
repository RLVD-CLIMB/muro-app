import { supabase, type Profile } from './supabase.ts'

export class JoinError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'JoinError'
  }
}

export const INVALID_CODE_MESSAGE = 'Código de invitación no válido'

export async function getProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
  if (error) throw error
  return data
}

export async function joinGroup(code: string, name: string): Promise<Profile> {
  const { data, error } = await supabase.rpc('join_group', { code, name })
  if (error) {
    throw new JoinError(error.message.includes(INVALID_CODE_MESSAGE) ? INVALID_CODE_MESSAGE : 'No se pudo unir al grupo')
  }
  return data as Profile
}
