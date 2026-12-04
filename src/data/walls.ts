// Tipos y funciones puras del muro (sin acceso a la red: ver wallsApi.ts)
import type { Point } from '../lib/geometry/homography.ts'
import { WALL_UNITS_PER_STEP } from '../lib/geometry/scale.ts'
import type { HoldShape } from '../lib/geometry/shapes.ts'
import { clipByCut, clipToConvex, shapeCenter, sideOf, triangulate, type Cut } from '../lib/geometry/cut.ts'
import { panelToWall, type PanelPlacement } from '../lib/geometry/wall.ts'
import type { Rect } from '../lib/image/rectify.ts'
import type { Database } from './types.ts'

type Tables = Database['public']['Tables']
/** `joint` puede faltar: solo lo tienen los paneles girados */
export type Panel = Omit<Tables['panels']['Row'], 'joint'> & { joint?: Tables['panels']['Row']['joint'] }
export type WallVersion = Tables['wall_versions']['Row']
export type HoldKind = 'hold' | 'volume'

export type Hold = { id: string; panelId: string; kind: HoldKind; shape: HoldShape }

export type WallData = { version: WallVersion; panels: Panel[]; holds: Hold[] }

/** Colocación del panel en el muro desplegado: la escala lleva px de su foto a la unidad común. */
// shortcut: el giro se guarda en `joint` (columna sin uso) para no migrar la base; darle columna propia si crece
export function panelRotation(p: Panel): number {
  const r = (p.joint as { rotation?: unknown } | null | undefined)?.rotation
  return typeof r === 'number' ? r : 0
}

export function panelPlacement(p: Panel): PanelPlacement {
  const angle = panelRotation(p)
  return { offsetX: p.offset_x, offsetY: p.offset_y, scale: WALL_UNITS_PER_STEP / p.px_per_step, ...(angle ? { angle } : {}) }
}

export function placementsById(panels: readonly Panel[]): Record<string, PanelPlacement> {
  return Object.fromEntries(panels.map((p) => [p.id, panelPlacement(p)]))
}

/** Rectángulo que envuelve todos los paneles, en unidades de muro. */
export function wallBounds(panels: readonly Panel[]): Rect {
  if (panels.length === 0) return { x: 0, y: 0, w: 1, h: 1 }
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const p of panels) {
    const placement = panelPlacement(p)
    const r = panelVisibleRect(p)
    // Girada, hacen falta todos los vértices, no solo dos esquinas
    const outline = panelOutline(p)
    const pts = outline.length >= 3 ? outline
      : [{ x: r.x, y: r.y }, { x: r.x + r.w, y: r.y }, { x: r.x + r.w, y: r.y + r.h }, { x: r.x, y: r.y + r.h }]
    for (const q of pts.map((pt) => panelToWall(pt, placement))) {
      minX = Math.min(minX, q.x)
      minY = Math.min(minY, q.y)
      maxX = Math.max(maxX, q.x)
      maxY = Math.max(maxY, q.y)
    }
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY }
}

export function panelOutline(p: Panel): Point[] {
  return Array.isArray(p.outline) ? (p.outline as unknown as Point[]) : []
}

/** Cortes del panel con sus vecinos de panorámica (en `joint`, como el giro) */
export function panelCuts(p: Panel): Cut[] {
  const c = (p.joint as { cuts?: unknown } | null | undefined)?.cuts
  return Array.isArray(c) ? (c as Cut[]) : []
}

/** Contorno del panel, o la foto entera si no tiene */
export function panelShape(p: Panel): Point[] {
  const base = panelOutline(p)
  return base.length >= 3 ? base : [{ x: 0, y: 0 }, { x: p.width_px, y: 0 }, { x: p.width_px, y: p.height_px }, { x: 0, y: p.height_px }]
}

/** Contorno que se ve: el del panel recortado por sus cortes. Sin contorno ni cortes, [] (la foto entera). */
export function visibleOutline(p: Panel): Point[] {
  const cuts = panelCuts(p)
  if (!cuts.length) return panelOutline(p)
  return cuts.reduce((poly, c) => clipByCut(poly, c), panelShape(p))
}

/**
 * Trozos que se dibujan de la foto: lo visible más, por cada corte, la franja del fundido,
 * solo donde también hay foto del vecino (si no, asomaría un trozo suelto de pared).
 */
export function photoPieces(p: Panel): Point[][] {
  const cuts = panelCuts(p)
  const bands = cuts.flatMap((c) => {
    const band = cuts.reduce((poly, o) => clipByCut(poly, o, o === c ? o.fade : 0), panelShape(p))
    // El contorno del vecino puede tener muescas: se recorta por cada uno de sus triángulos
    return c.partner ? triangulate(c.partner).map((t) => clipToConvex(band, t)) : [band]
  })
  return [visibleOutline(p), ...bands].filter((poly) => poly.length >= 3)
}

/** Quita las presas que han quedado del lado cortado de su panel (las tapa el vecino) */
export function visibleHolds(panels: readonly Panel[], holds: readonly Hold[]): Hold[] {
  const cuts = new Map(panels.map((p) => [p.id, panelCuts(p)]))
  return holds.filter((h) => (cuts.get(h.panelId) ?? []).every((c) => sideOf(c, shapeCenter(h.shape)) >= 0))
}

/** Parte visible del panel, en px de su foto: el contorno si lo tiene; si no, la foto entera. */
export function panelVisibleRect(p: Panel): Rect {
  const pts = panelOutline(p)
  if (pts.length < 3) return { x: 0, y: 0, w: p.width_px, h: p.height_px }
  const xs = pts.map((q) => q.x)
  const ys = pts.map((q) => q.y)
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

export function toHold(row: { id: string; panel_id: string; kind: string; shape: unknown }): Hold {
  return { id: row.id, panelId: row.panel_id, kind: row.kind === 'volume' ? 'volume' : 'hold', shape: row.shape as HoldShape }
}
