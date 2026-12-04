import type { HoldChanges } from '../data/adminApi.ts'
import { panelPlacement, visibleOutline, type Hold, type Panel } from '../data/walls.ts'
import type { Point } from '../lib/geometry/homography.ts'
import { distanceToSegment, distanceToShape } from '../lib/geometry/shapes.ts'
import { wallToPanel } from '../lib/geometry/wall.ts'

/** Radio de una presa nueva, en unidades de muro (¼ de hueco de rejilla). */
export const DEFAULT_HOLD_RADIUS = 25

/** Panel cuyo contorno contiene el punto (en unidades de muro), o null. */
export function panelAt(point: Point, panels: readonly Panel[]): Panel | null {
  for (const p of panels) {
    const local = wallToPanel(point, panelPlacement(p))
    const outline = visibleOutline(p)
    const inside = outline.length >= 3
      ? distanceToShape(local, { type: 'polygon', points: outline }) === 0
      : local.x >= 0 && local.y >= 0 && local.x <= p.width_px && local.y <= p.height_px
    if (inside) return p
  }
  return null
}

export function newHoldAt(point: Point, panel: Panel): Hold {
  const { scale } = panelPlacement(panel)
  const c = wallToPanel(point, panelPlacement(panel))
  const r = DEFAULT_HOLD_RADIUS / scale
  return {
    id: crypto.randomUUID(),
    panelId: panel.id,
    kind: 'hold',
    shape: { type: 'ellipse', cx: c.x, cy: c.y, rx: r, ry: r, rot: 0 },
  }
}

/** Mueve una presa (dx, dy en unidades de muro; scale = unidades de muro por px de su foto). */
export function moveHold(h: Hold, dx: number, dy: number, scale: number): Hold {
  const mx = dx / scale
  const my = dy / scale
  if (h.shape.type === 'ellipse') return { ...h, shape: { ...h.shape, cx: h.shape.cx + mx, cy: h.shape.cy + my } }
  return { ...h, shape: { ...h.shape, points: h.shape.points.map((p) => ({ x: p.x + mx, y: p.y + my })) } }
}

/** Mueve un vértice de un contorno (dx, dy en unidades de muro, ya sin el giro del panel) */
export function movePoint(h: Hold, i: number, dx: number, dy: number, scale: number): Hold {
  if (h.shape.type !== 'polygon') return h
  const points = h.shape.points.map((p, j) => (j === i ? { x: p.x + dx / scale, y: p.y + dy / scale } : p))
  return { ...h, shape: { type: 'polygon', points } }
}

/** Mete `p` (px del panel) en el lado del contorno más cercano; devuelve la presa y el índice del punto nuevo */
export function insertPoint(h: Hold, p: Point): { hold: Hold; index: number } | null {
  if (h.shape.type !== 'polygon') return null
  const pts = h.shape.points
  let best = 0
  let bestDist = Infinity
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length]!
    const d = distanceToSegment(p, a, b)
    if (d < bestDist) { bestDist = d; best = i }
  })
  const points = [...pts.slice(0, best + 1), p, ...pts.slice(best + 1)]
  return { hold: { ...h, shape: { type: 'polygon', points } }, index: best + 1 }
}

/** Quita un vértice; un contorno nunca baja de 3 puntos */
export function removePoint(h: Hold, i: number): Hold {
  if (h.shape.type !== 'polygon' || h.shape.points.length <= 3) return h
  return { ...h, shape: { type: 'polygon', points: h.shape.points.filter((_, j) => j !== i) } }
}

/** Ancho y alto (diámetros, en unidades de muro) y giro en grados de una presa elíptica. */
export function setHoldSize(h: Hold, size: { widthUnits: number; heightUnits: number; rot: number }, scale: number): Hold {
  if (h.shape.type !== 'ellipse') return h
  return { ...h, shape: { ...h.shape, rx: size.widthUnits / 2 / scale, ry: size.heightUnits / 2 / scale, rot: size.rot } }
}

export function diffHolds(original: readonly Hold[], current: readonly Hold[]): HoldChanges {
  const before = new Map(original.map((h) => [h.id, h]))
  const now = new Set(current.map((h) => h.id))
  return {
    created: current.filter((h) => !before.has(h.id)),
    updated: current.filter((h) => {
      const o = before.get(h.id)
      return o !== undefined && JSON.stringify(o) !== JSON.stringify(h)
    }),
    deleted: original.filter((h) => !now.has(h.id)).map((h) => h.id),
  }
}
