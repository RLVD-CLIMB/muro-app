import { supabase } from './supabase.ts'
import type { WallData } from './walls.ts'
import type { HoldRole } from '../lib/roles.ts'

export type GuestProblem = { id: string; name: string; grade: number; setter: string; roles: Record<string, HoldRole> | null }
export type GuestSample = { site: string; wall: WallData; problems: GuestProblem[] }

/** Unos pocos bloques del muro público más cercano; null si no hay ninguno al lado */
export async function guestSample(lat: number, lng: number): Promise<GuestSample | null> {
  const { data, error } = await supabase.rpc('guest_sample', { lat, lng })
  if (error) throw new Error('No se pudo cargar el muro')
  return data as GuestSample | null
}
