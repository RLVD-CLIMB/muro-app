import { supabase } from './supabase.ts'
import { toHold, visibleHolds, type WallData } from './walls.ts'

type HoldRow = Parameters<typeof toHold>[0]
import type { ProblemListItem } from './problems.ts'

export type GuestSample = { site: string; wall: WallData; problems: ProblemListItem[] }

/** Unos pocos bloques de la pared del grupo; null si no hay ninguna publicada */
export async function guestWall(): Promise<GuestSample | null> {
  const { data, error } = await supabase.rpc('guest_wall')
  if (error) throw new Error('No se pudo cargar el muro')
  const sample = data as unknown as (Omit<GuestSample, 'wall'> & { wall: Omit<WallData, 'holds'> & { holds: HoldRow[] } }) | null
  // La base devuelve las presas como filas: se convierten igual que en loadVersion
  return sample && { ...sample, problems: sample.problems.map((p) => ({ ...p, roles: p.roles ?? {} })), wall: { ...sample.wall, holds: visibleHolds(sample.wall.panels, sample.wall.holds.map(toHold)) } }
}
