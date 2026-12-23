import { supabase, type Profile } from './supabase.ts'

/** Lo visto en este rato, por cuenta: cuenta ya, aunque la base tarde y el perfil en memoria sea el de antes */
const justSeen = new Map<string, Set<string>>()

/** Los avisos de la guía ya vistos; null si no se sabe (un perfil guardado sin conexión de antes de la guía) */
export function seenSteps(profile: Profile): Set<string> | null {
  return profile.guides_seen ? new Set([...profile.guides_seen, ...(justSeen.get(profile.id) ?? [])]) : null
}

async function save(userId: string, guides_seen: string[]): Promise<void> {
  const { error } = await supabase.from('profiles').update({ guides_seen }).eq('id', userId)
  if (error) throw new Error('No se pudo guardar')
}

export async function markSeen(profile: Profile, ids: string[]): Promise<void> {
  justSeen.set(profile.id, new Set([...(justSeen.get(profile.id) ?? []), ...ids]))
  await save(profile.id, [...seenSteps(profile)!])
}

/** «Ver la guía otra vez»: cada pantalla vuelve a explicarse al entrar */
export async function restartGuide(userId: string): Promise<void> {
  await save(userId, [])
  justSeen.delete(userId)
}
