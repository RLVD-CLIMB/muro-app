import { supabase } from './supabase.ts'
import { toHold, type Panel, type WallData } from './walls.ts'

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
  if (error) throw error
  if (!version) return null

  const { data: panels, error: panelsError } = await supabase
    .from('panels').select('*').eq('version_id', version.id).order('position')
  if (panelsError) throw panelsError

  const panelIds = (panels ?? []).map((p) => p.id)
  const { data: holds, error: holdsError } = panelIds.length
    ? await supabase.from('holds').select('*').in('panel_id', panelIds)
    : { data: [], error: null }
  if (holdsError) throw holdsError

  return { version, panels: panels ?? [], holds: (holds ?? []).map(toHold) }
}
