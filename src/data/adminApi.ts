// Operaciones del admin sobre la pared: versiones, paneles y publicación.
// La base de datos impide estas operaciones a quien no sea admin (RLS).
import type { Point } from '../lib/geometry/homography.ts'
import type { HoldShape } from '../lib/geometry/shapes.ts'
import type { Cut } from '../lib/geometry/cut.ts'
import type { Json } from './types.ts'
import { allRows, PAGE_SIZE } from './allRows.ts'
import { dbMessage } from './dbMessage.ts'
import { supabase } from './supabase.ts'
import type { Hold, Panel, WallVersion } from './walls.ts'
import { signPhotos, WALL_PHOTOS_BUCKET } from './wallsApi.ts'

export type VersionWithPanels = WallVersion & { panels: Panel[] }

/** Todas las versiones (el admin ve también los borradores), la más nueva primero, con sus paneles. */
export async function listVersions(): Promise<VersionWithPanels[]> {
  const { data, error } = await supabase
    .from('wall_versions')
    .select('*, panels(*)')
    .order('created_at', { ascending: false })
  if (error) throw error
  const list = (data ?? []).map((v) => ({
    ...v,
    panels: [...((v as { panels?: Panel[] }).panels ?? [])].sort((a, b) => a.position - b.position),
  }))
  await signPhotos(list.flatMap((v) => v.panels.map((p) => p.image_path)))
  return list
}

export async function createVersion(name: string, siteId: string, isPrivate = true): Promise<WallVersion> {
  const { data, error } = await supabase.from('wall_versions').insert({ name: name.trim(), site_id: siteId, is_private: isPrivate }).select().single()
  if (error || !data) throw new Error('No se pudo crear la pared')
  return data
}

/** Pública (cualquiera con cuenta la ve) o privada (hace falta su código). Solo el admin. */
export async function setWallPrivacy(id: string, isPrivate: boolean): Promise<void> {
  const { data, error } = await supabase.from('wall_versions').update({ is_private: isPrivate }).eq('id', id).select('id')
  if (error || !data?.length) throw new Error('No se pudo cambiar quién ve la pared')
}

/** El último día de la pared (AAAA-MM-DD), o null si aún no se sabe. Solo el admin. */
export async function setWallEnd(id: string, endsOn: string | null): Promise<void> {
  const { data, error } = await supabase.from('wall_versions').update({ ends_on: endsOn }).eq('id', id).select('id')
  if (error || !data?.length) throw new Error('No se pudo guardar la fecha')
}

/**
 * Borra un borrador (filas) y después las fotos de sus paneles. No usa funciones de la base.
 * No lanza por las fotos: devuelve cuántas quedan.
 */
export async function deleteVersion(id: string): Promise<{ photosLeft: number }> {
  // Las rutas se leen antes: al borrar la pared, sus paneles desaparecen con ella
  const { data, error: readError } = await supabase.from('panels').select('image_path').eq('version_id', id).order('position')
  if (readError) throw new Error('No se pudo borrar la pared')
  const { error } = await supabase.from('wall_versions').delete().eq('id', id)
  if (error) throw new Error('No se pudo borrar la pared')
  return { photosLeft: await removeAllPhotos((data ?? []).map((p) => p.image_path)) }
}

/** `keep`: es otra pared más; sin él sustituye a las activas de su sitio */
export async function publishVersion(id: string, keep = false): Promise<void> {
  const { error } = await supabase.rpc('publish_version', { v: id, keep })
  if (error) throw new Error(dbMessage(error, 'No se pudo publicar la pared'))
}

/** Activa o desactiva una pared publicada. Activar apaga la anterior activa (lo hace la base). */
export async function setVersionActive(id: string, active: boolean, keep = false): Promise<void> {
  const { error } = await supabase.rpc('set_version_active', { v: id, active, keep })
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
 * Borra fotos y devuelve las que quedan, sin lanzar. Storage no da error cuando las
 * reglas no le dejan borrar: solo cuenta como borrada la que devuelve.
 */
async function removePhotos(paths: string[], bucket: string): Promise<string[]> {
  try {
    const { data, error } = await supabase.storage.from(bucket).remove(paths)
    if (error) return paths
    const removed = new Set((data ?? []).map((o) => o.name))
    return paths.filter((p) => !removed.has(p))
  } catch {
    return paths
  }
}

/** Borra las fotos reintentando una vez las que falten. Devuelve cuántas quedan. */
export async function removeAllPhotos(paths: string[], bucket = WALL_PHOTOS_BUCKET): Promise<number> {
  if (paths.length === 0) return 0
  let left = await removePhotos(paths, bucket)
  if (left.length > 0) left = await removePhotos(left, bucket)
  return left.length
}

/**
 * Borra el muro en la base (bloques, paneles, presas) y después sus fotos de Storage,
 * reintentando una vez las que falten. No lanza por ellas: devuelve cuántas quedan.
 */
export async function deleteWall(id: string): Promise<{ photosLeft: number }> {
  const { data, error } = await supabase.rpc('delete_wall', { v: id })
  if (error || !data) throw new Error('No se pudo borrar el muro')
  return { photosLeft: await removeAllPhotos(data as unknown as string[]) }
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
  await signPhotos([path])
  return data
}

export async function deletePanel(panel: Pick<Panel, 'id' | 'image_path'>): Promise<{ photosLeft: number }> {
  const { error } = await supabase.from('panels').delete().eq('id', panel.id)
  if (error) throw new Error('No se pudo borrar el panel')
  return { photosLeft: (await removePhotos([panel.image_path], WALL_PHOTOS_BUCKET)).length }
}

/** Guarda la colocación de los paneles en el muro desplegado. */
/** Con giro o cortes, `joint` se reescribe entero: hay que pasar los dos si el panel tiene ambos. */
export async function updatePanelOffsets(offsets: Record<string, { offsetX: number; offsetY: number; rotation?: number; pxPerStep?: number; cuts?: Cut[] }>): Promise<void> {
  const results = await Promise.all(Object.entries(offsets).map(([id, o]) =>
    supabase.from('panels').update({
      offset_x: o.offsetX, offset_y: o.offsetY,
      ...(o.rotation === undefined && o.cuts === undefined ? {} : {
        joint: { ...(o.rotation === undefined ? {} : { rotation: o.rotation }), ...(o.cuts === undefined ? {} : { cuts: o.cuts as unknown as Json }) },
      }),
      ...(o.pxPerStep === undefined ? {} : { px_per_step: o.pxPerStep }),
    }).eq('id', id)))
  if (results.some((r) => r.error)) throw new Error('No se pudo guardar la posición de los paneles')
}

export class HoldInUseError extends Error {
  /** Presas usadas en bloques que se pueden ver (puede faltar alguna de un borrador ajeno) */
  readonly holdIds: string[]
  constructor(uses: { problem_id: string; hold_id: string }[]) {
    const count = new Set(uses.map((u) => u.problem_id)).size
    const where = !count ? 'algún bloque (puede ser un borrador de otra persona)'
      : count === 1 ? '1 bloque'
      : `${count} bloques`
    super(`Una de las presas que quieres borrar se usa en ${where}; no se puede borrar`)
    this.holdIds = [...new Set(uses.map((u) => u.hold_id))]
    this.name = 'HoldInUseError'
  }
}

/** Lo que el detector encontró en un panel (px de su foto), antes de cualquier corrección del admin */
export type PanelDetection = { shapes: HoldShape[]; candidates: HoldShape[]; provider: string; inputSize: number }

/** Guarda la detección cruda de un panel, para comparar luego con las presas finales y reentrenar el modelo. */
export async function saveDetection(panelId: string, d: PanelDetection): Promise<void> {
  const { error } = await supabase.from('panel_detections').upsert(
    { panel_id: panelId, shapes: d.shapes as unknown as NonNullable<Json>, candidates: d.candidates as unknown as NonNullable<Json>, provider: d.provider, input_size: d.inputSize },
    { onConflict: 'panel_id' },
  )
  if (error) throw new Error('No se pudo guardar la detección del panel')
}

export type HoldChanges = { created: Hold[]; updated: Hold[]; deleted: string[] }

const holdRow = (h: Hold) => ({ id: h.id, panel_id: h.panelId, kind: h.kind, shape: h.shape })

/**
 * Guarda los cambios del editor de presas: bajas, altas y cambios, cada grupo en una sola petición.
 * Las bajas van primero; si alguna presa está en un bloque, no se borra ninguna y se avisa.
 */
export async function saveHolds({ created, updated, deleted }: HoldChanges): Promise<void> {
  if (deleted.length) {
    const { error } = await supabase.from('holds').delete().in('id', deleted)
    if (error) {
      if (error.code === '23503') {
        const { data } = await supabase.from('problem_holds').select('problem_id, hold_id').in('hold_id', deleted)
        throw new HoldInUseError(data ?? [])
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
    // Una sola petición: "Ajustar contornos" cambia cientos de presas a la vez
    const { error } = await supabase.from('holds').upsert(updated.map(holdRow), { onConflict: 'id' })
    if (error) throw new Error('No se pudieron guardar los cambios de las presas')
  }
}

const DAY_MS = 24 * 60 * 60 * 1000

/** Fotos del bucket sin panel. Solo las de más de un día: una recién subida puede ser de un alta a medias. */
export function orphanPhotos(files: readonly { path: string; createdAt: string | null }[], used: ReadonlySet<string>, now = Date.now()): string[] {
  return files.filter((f) => !used.has(f.path) && f.createdAt !== null && now - Date.parse(f.createdAt) > DAY_MS).map((f) => f.path)
}

/** Busca las fotos que quedaron en Storage sin panel (si falló su borrado). */
export async function findOrphanPhotos(): Promise<string[]> {
  const bucket = supabase.storage.from(WALL_PHOTOS_BUCKET)
  const list = async (prefix: string) => {
    const { data, error } = await bucket.list(prefix, { limit: PAGE_SIZE })
    if (error) throw error
    // shortcut: hasta 1.000 carpetas o fotos por carpeta; de sobra para un grupo de amigos
    return data ?? []
  }
  try {
    const folders = (await list('')).filter((f) => f.id === null).map((f) => f.name)
    const files = (await Promise.all(folders.map(async (dir) =>
      (await list(dir)).filter((f) => f.id !== null).map((f) => ({ path: `${dir}/${f.name}`, createdAt: f.created_at ?? null }))))).flat()
    const panels = await allRows<{ image_path: string }>((from, to) => supabase.from('panels').select('image_path').order('id').range(from, to))
    return orphanPhotos(files, new Set(panels.map((p) => p.image_path)))
  } catch {
    throw new Error('No se pudieron revisar las fotos')
  }
}

/** Lo que dejaron en el chat, los ejercicios y las solicitudes las cuentas borradas. Es cosa del administrador principal: a otro le sale vacío. */
export async function leftBehindFiles(): Promise<{ bucket: string; path: string }[]> {
  const { data, error } = await supabase.rpc('left_behind_files')
  // PGRST202: la base aún no tiene la función
  if (error?.code === '42501' || error?.code === 'PGRST202') return []
  if (error) throw new Error('No se pudieron revisar las fotos')
  return data
}
