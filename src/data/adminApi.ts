// Operaciones del admin sobre la pared: versiones, paneles y publicación.
// La base de datos impide estas operaciones a quien no sea admin (RLS).
import type { Point } from '../lib/geometry/homography.ts'
import { supabase } from './supabase.ts'
import type { Hold, Panel, WallVersion } from './walls.ts'
import { WALL_PHOTOS_BUCKET } from './wallsApi.ts'

export type VersionWithPanels = WallVersion & { panels: Panel[] }

/** Todas las versiones (el admin ve también los borradores), la más nueva primero, con sus paneles. */
export async function listVersions(): Promise<VersionWithPanels[]> {
  const { data, error } = await supabase
    .from('wall_versions')
    .select('*, panels(*)')
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []).map((v) => ({
    ...v,
    panels: [...((v as { panels?: Panel[] }).panels ?? [])].sort((a, b) => a.position - b.position),
  }))
}

export async function createVersion(name: string): Promise<WallVersion> {
  const { data, error } = await supabase.from('wall_versions').insert({ name: name.trim() }).select().single()
  if (error || !data) throw new Error('No se pudo crear la pared')
  return data
}

export async function deleteVersion(id: string): Promise<void> {
  const { error } = await supabase.from('wall_versions').delete().eq('id', id)
  if (error) throw new Error('No se pudo borrar la pared')
}

export async function publishVersion(id: string): Promise<void> {
  const { error } = await supabase.rpc('publish_version', { v: id })
  if (error) throw new Error(error.message || 'No se pudo publicar la pared')
}

/** Activa o desactiva una pared publicada. Activar apaga la anterior activa (lo hace la base). */
export async function setVersionActive(id: string, active: boolean): Promise<void> {
  const { error } = await supabase.rpc('set_version_active', { v: id, active })
  if (error) throw new Error('No se pudo cambiar la pared activa')
}

export type WallDeletionSummary = { problems: number; drafts: number; ascents: number }

/** Cuántos bloques, borradores y ascensiones se perderían al borrar la pared. */
export async function wallDeletionSummary(id: string): Promise<WallDeletionSummary> {
  const { data, error } = await supabase.rpc('wall_deletion_summary', { v: id })
  if (error || !data) throw new Error('No se pudo calcular lo que se borra')
  const s = data as unknown as WallDeletionSummary
  return { problems: Number(s.problems), drafts: Number(s.drafts), ascents: Number(s.ascents) }
}

/**
 * Borra el muro en la base (bloques, paneles, presas) y después sus fotos de Storage.
 * Si Storage falla dos veces, no lanza: devuelve cuántas fotos quedan para avisar.
 */
export async function deleteWall(id: string): Promise<{ photosLeft: number }> {
  const { data, error } = await supabase.rpc('delete_wall', { v: id })
  if (error || !data) throw new Error('No se pudo borrar el muro')
  const paths = data as unknown as string[]
  if (paths.length === 0) return { photosLeft: 0 }
  const bucket = supabase.storage.from(WALL_PHOTOS_BUCKET)
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const { error: removeError } = await bucket.remove(paths)
      if (!removeError) return { photosLeft: 0 }
    } catch {
      // Se reintenta una vez; si vuelve a fallar, se cuentan las fotos que quedan
    }
  }
  return { photosLeft: paths.length }
}

export type NewPanel = {
  versionId: string
  image: Blob
  name: string
  angleDeg: number
  gridCols: number
  gridRows: number
  pxPerStep: number
  widthPx: number
  heightPx: number
  outline: Point[]
  position: number
  /** Colocación inicial en el muro desplegado (unidades de muro) */
  offsetX: number
  offsetY: number
}

/** Sube la foto enderezada y da de alta el panel. Si el alta falla, borra la foto. */
export async function addPanel(p: NewPanel): Promise<Panel> {
  const id = crypto.randomUUID()
  const path = `${p.versionId}/${id}.jpg`
  const bucket = supabase.storage.from(WALL_PHOTOS_BUCKET)
  const { error: uploadError } = await bucket.upload(path, p.image, { contentType: 'image/jpeg', upsert: false })
  if (uploadError) throw new Error('No se pudo subir la foto')

  const { data, error } = await supabase.from('panels').insert({
    id,
    version_id: p.versionId,
    position: p.position,
    name: p.name.trim(),
    angle_deg: p.angleDeg,
    image_path: path,
    width_px: p.widthPx,
    height_px: p.heightPx,
    grid_cols: p.gridCols,
    grid_rows: p.gridRows,
    px_per_step: p.pxPerStep,
    outline: p.outline,
    offset_x: p.offsetX,
    offset_y: p.offsetY,
  }).select().single()
  if (error || !data) {
    await bucket.remove([path])
    throw new Error('No se pudo guardar el panel')
  }
  return data
}

export async function deletePanel(panel: Pick<Panel, 'id' | 'image_path'>): Promise<void> {
  const { error } = await supabase.from('panels').delete().eq('id', panel.id)
  if (error) throw new Error('No se pudo borrar el panel')
  await supabase.storage.from(WALL_PHOTOS_BUCKET).remove([panel.image_path])
}

/** Guarda la colocación de los paneles en el muro desplegado. */
export async function updatePanelOffsets(offsets: Record<string, { offsetX: number; offsetY: number }>): Promise<void> {
  const results = await Promise.all(Object.entries(offsets).map(([id, o]) =>
    supabase.from('panels').update({ offset_x: o.offsetX, offset_y: o.offsetY }).eq('id', id)))
  if (results.some((r) => r.error)) throw new Error('No se pudo guardar la posición de los paneles')
}

export class HoldInUseError extends Error {
  constructor(count: number) {
    super(count === 1
      ? 'Una de las presas que quieres borrar se usa en 1 bloque; no se puede borrar'
      : `Una de las presas que quieres borrar se usa en ${count} bloques; no se puede borrar`)
    this.name = 'HoldInUseError'
  }
}

export type HoldChanges = { created: Hold[]; updated: Hold[]; deleted: string[] }

const holdRow = (h: Hold) => ({ id: h.id, panel_id: h.panelId, kind: h.kind, shape: h.shape })

/**
 * Guarda los cambios del editor de presas: altas en bloque, cambios y bajas.
 * Las bajas van primero; si alguna presa está en un bloque, no se borra ninguna y se avisa.
 */
export async function saveHolds({ created, updated, deleted }: HoldChanges): Promise<void> {
  if (deleted.length) {
    const { error } = await supabase.from('holds').delete().in('id', deleted)
    if (error) {
      if (error.code === '23503') {
        const { count } = await supabase.from('problem_holds').select('*', { count: 'exact', head: true }).in('hold_id', deleted)
        throw new HoldInUseError(count ?? 1)
      }
      throw new Error('No se pudieron borrar las presas')
    }
  }
  if (created.length) {
    // Por id: si un guardado quedó a medias, reintentarlo no choca con las presas ya dadas de alta
    const { error } = await supabase.from('holds').upsert(created.map(holdRow), { onConflict: 'id' })
    if (error) throw new Error('No se pudieron guardar las presas nuevas')
  }
  if (updated.length) {
    const results = await Promise.all(updated.map((h) =>
      supabase.from('holds').update({ kind: h.kind, shape: h.shape }).eq('id', h.id)))
    if (results.some((r) => r.error)) throw new Error('No se pudieron guardar los cambios de las presas')
  }
}
