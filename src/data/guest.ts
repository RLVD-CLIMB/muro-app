import { supabase } from './supabase.ts'
import { toHold, visibleHolds, type WallData } from './walls.ts'
import { panelImageUrl, signPhotos } from './wallsApi.ts'

type HoldRow = Parameters<typeof toHold>[0]
import type { ProblemListItem } from './problems.ts'

export type GuestSample = { site: string; wall: WallData; problems: ProblemListItem[] }

/** Unos pocos bloques de un sitio público; null si ya no es público o no tiene pared publicada */
export async function guestWall(site: string): Promise<GuestSample | null> {
  const { data, error } = await supabase.rpc('guest_site_wall', { site })
  if (error) throw new Error('No se pudo cargar el muro')
  const sample = data as unknown as (Omit<GuestSample, 'wall'> & { wall: Omit<WallData, 'holds'> & { holds: HoldRow[] } }) | null
  await signPhotos((sample?.wall.panels ?? []).map((p) => p.image_path))
  // La base devuelve las presas como filas: se convierten igual que en loadVersion
  return sample && { ...sample, problems: sample.problems.map((p) => ({ ...p, roles: p.roles ?? {} })), wall: { ...sample.wall, holds: visibleHolds(sample.wall.panels, sample.wall.holds.map(toHold)) } }
}

/** Una foto de la pared de cada sitio público, por id del sitio (para el mapa) */
export async function guestPhotos(): Promise<Record<string, string>> {
  const { data, error } = await supabase.rpc('guest_site_photos')
  if (error) throw new Error('No se pudieron cargar las fotos')
  await signPhotos((data ?? []).map((r) => r.image_path))
  return Object.fromEntries((data ?? []).map((r) => [r.site, panelImageUrl({ image_path: r.image_path })]))
}

export type LockedSite = { id: string; name: string; kind: 'rocodromo' | 'calle'; lat: number | null; lng: number | null }

/** Los sitios privados, solo para enseñarlos bloqueados en el mapa */
export async function guestLockedSites(): Promise<LockedSite[]> {
  const { data, error } = await supabase.rpc('guest_locked_sites')
  if (error) throw new Error('No se pudieron cargar los sitios')
  return (data ?? []) as LockedSite[]
}
