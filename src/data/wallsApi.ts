import { allRows } from './allRows.ts'
import { supabase } from './supabase.ts'
import { toHold, visibleHolds, type Panel, type WallData } from './walls.ts'

export const WALL_PHOTOS_BUCKET = 'wall-photos'

export function panelImageUrl(p: Panel): string {
  return supabase.storage.from(WALL_PHOTOS_BUCKET).getPublicUrl(p.image_path).data.publicUrl
}

/** Carga una versión del muro con sus paneles y presas (la activa si no se indica). */
export async function loadVersion(versionId?: string): Promise<WallData | null> {
  const versionQuery = supabase.from('wall_versions').select('*')
  const { data: version, error } = await (versionId
    ? versionQuery.eq('id', versionId)
    : versionQuery.eq('is_active', true)
  ).maybeSingle()
  // 22P02: el id de la dirección no es un uuid, así que no hay tal pared
  if (error?.code === '22P02') return null
  if (error) throw error
  if (!version) return null

  const { data: panels, error: panelsError } = await supabase
    .from('panels').select('*').eq('version_id', version.id).order('position')
  if (panelsError) throw panelsError

  const panelIds = (panels ?? []).map((p) => p.id)
  const holds = panelIds.length
    ? await allRows((from, to) => supabase.from('holds').select('*').in('panel_id', panelIds).order('id').range(from, to))
    : []

  return { version, panels: panels ?? [], holds: visibleHolds(panels ?? [], holds.map(toHold)) }
}

export type PublishedWall = { id: string; name: string; is_active: boolean }

/** Las paredes publicadas: la activa primero y luego de la más nueva a la más antigua. */
export async function listPublishedWalls(): Promise<PublishedWall[]> {
  const { data, error } = await supabase
    .from('wall_versions')
    .select('id, name, is_active')
    // El admin también puede leer la pared en preparación: aquí no entra
    .not('published_at', 'is', null)
    .order('is_active', { ascending: false })
    .order('published_at', { ascending: false })
  if (error) throw error
  return data ?? []
}
