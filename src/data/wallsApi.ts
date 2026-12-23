import { allRows } from './allRows.ts'
import { cached } from './offlineCache.ts'
import { supabase } from './supabase.ts'
import { toHold, visibleHolds, type Panel, type WallData } from './walls.ts'

export const WALL_PHOTOS_BUCKET = 'wall-photos'

const SIGNED_HOURS = 24
const signed = new Map<string, { url: string; until: number }>()

/**
 * Las fotos son privadas: pide direcciones temporales de las que puede ver quien mira.
 * Si falla (sin red), panelImageUrl da la dirección fija, que es la que reconoce la copia del móvil (public/sw.js).
 */
export async function signPhotos(paths: readonly string[]): Promise<void> {
  const need = [...new Set(paths)].filter((p) => (signed.get(p)?.until ?? 0) < Date.now())
  if (!need.length) return
  try {
    const { data } = await supabase.storage.from(WALL_PHOTOS_BUCKET).createSignedUrls(need, SIGNED_HOURS * 3600)
    // Se renuevan a la mitad: una foto pedida justo antes de caducar aún se abre
    const until = Date.now() + SIGNED_HOURS * 1800_000
    for (const d of data ?? []) if (d.path && d.signedUrl) signed.set(d.path, { url: d.signedUrl, until })
  } catch { /* se queda la dirección fija */ }
}

export function panelImageUrl(p: Pick<Panel, 'image_path'>): string {
  return signed.get(p.image_path)?.url ?? supabase.storage.from(WALL_PHOTOS_BUCKET).getPublicUrl(p.image_path).data.publicUrl
}

/** Carga una versión del muro con sus paneles y presas (la activa si no se indica). */
export const loadVersion = (versionId?: string): Promise<WallData | null> =>
  cached(`version:${versionId ?? 'activa'}`, () => fetchVersion(versionId))

async function fetchVersion(versionId?: string): Promise<WallData | null> {
  const versionQuery = supabase.from('wall_versions').select('*')
  const { data: version, error } = await (versionId
    ? versionQuery.eq('id', versionId)
    : versionQuery.eq('is_active', true).order('published_at', { ascending: false }).limit(1)
  ).maybeSingle()
  // 22P02: el id de la dirección no es un uuid, así que no hay tal pared
  if (error?.code === '22P02') return null
  if (error) throw error
  if (!version) return null

  const { data: panels, error: panelsError } = await supabase
    .from('panels').select('*').eq('version_id', version.id).order('position')
  if (panelsError) throw panelsError

  const panelIds = (panels ?? []).map((p) => p.id)
  const [holds] = await Promise.all([
    panelIds.length ? allRows((from, to) => supabase.from('holds').select('*').in('panel_id', panelIds).order('id').range(from, to)) : [],
    signPhotos((panels ?? []).map((p) => p.image_path)),
  ])

  return { version, panels: panels ?? [], holds: visibleHolds(panels ?? [], holds.map(toHold)) }
}

export type PublishedWall = { id: string; name: string; is_active: boolean; site_id: string; is_private: boolean; ends_on?: string | null; panels?: { image_path: string; position: number }[] }

/** Las paredes publicadas: la activa primero y luego de la más nueva a la más antigua. */
export const listPublishedWalls = (): Promise<PublishedWall[]> => cached('paredes', fetchPublishedWalls)

async function fetchPublishedWalls(): Promise<PublishedWall[]> {
  const { data, error } = await supabase
    .from('wall_versions')
    .select('id, name, is_active, site_id, is_private, ends_on, panels(image_path, position)')
    // El admin también puede leer la pared en preparación: aquí no entra
    .not('published_at', 'is', null)
    .order('is_active', { ascending: false })
    .order('published_at', { ascending: false })
  if (error) throw error
  return data ?? []
}
