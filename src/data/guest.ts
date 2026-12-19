import { supabase } from './supabase.ts'
import type { WallData } from './walls.ts'
import type { HoldRole } from '../lib/roles.ts'

export type GuestProblem = { id: string; name: string; grade: number; setter: string; roles: Record<string, HoldRole> | null }
export type GuestSample = { site: string; wall: WallData; problems: GuestProblem[] }

/** Unos pocos bloques de la pared del grupo; null si no hay ninguna publicada */
export async function guestWall(): Promise<GuestSample | null> {
  const { data, error } = await supabase.rpc('guest_wall')
  if (error) throw new Error('No se pudo cargar el muro')
  return data as GuestSample | null
}
