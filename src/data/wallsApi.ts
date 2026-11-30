import { supabase } from './supabase.ts'
import { resolvePanels } from './joint.ts'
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
  // 22P02: el id de la dirección no es un uuid, así que no hay tal pared
  if (error?.code === '22P02') return null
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

  return { version, panels: resolvePanels(panels ?? []), holds: (holds ?? []).map(toHold) }
}

export type ArchivedWall = {
  id: string
  name: string
  publishedAt: string
  coverPanel: Panel | null
  /** Solo bloques publicados */
  problemCount: number
  lastProblemAt: string | null
}

type ArchivedRow = {
  id: string
  name: string
  published_at: string
  panels: Panel[] | null
  problems: { created_at: string; is_draft: boolean }[] | null
}

/** Paredes publicadas que no son la activa: primero la de actividad más reciente. */
export async function listArchivedWalls(): Promise<ArchivedWall[]> {
  const { data, error } = await supabase
    .from('wall_versions')
    .select('id, name, published_at, panels(*), problems(created_at, is_draft)')
    // El admin también puede leer la pared en preparación: aquí no entra
    .not('published_at', 'is', null)
    .eq('is_active', false)
  if (error) throw error
  const time = (w: ArchivedWall) => Date.parse(w.lastProblemAt ?? w.publishedAt)
  return ((data ?? []) as unknown as ArchivedRow[]).map((v) => {
    const dates = (v.problems ?? []).filter((p) => !p.is_draft).map((p) => p.created_at)
    return {
      id: v.id,
      name: v.name,
      publishedAt: v.published_at,
      coverPanel: [...(v.panels ?? [])].sort((a, b) => a.position - b.position)[0] ?? null,
      problemCount: dates.length,
      lastProblemAt: dates.sort((a, b) => Date.parse(b) - Date.parse(a))[0] ?? null,
    }
  }).sort((a, b) => time(b) - time(a))
}
