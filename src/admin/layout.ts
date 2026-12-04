import { panelPlacement, panelShape, panelVisibleRect, wallBounds, type Panel } from '../data/walls.ts'
import { fitSimilarity, sideOf, type Cut } from '../lib/geometry/cut.ts'
import type { Point } from '../lib/geometry/homography.ts'
import { panelToWall, rotate, wallToPanel } from '../lib/geometry/wall.ts'
import { WALL_UNITS_PER_STEP } from '../lib/geometry/scale.ts'

/** Posición de un panel; `pxPerStep` solo si se ha cambiado su tamaño */
export type Offset = { offsetX: number; offsetY: number; rotation?: number; pxPerStep?: number; cuts?: Cut[] }
type Sized = Pick<Panel, 'width_px' | 'height_px' | 'px_per_step' | 'outline'>

const scaleOf = (p: Sized) => WALL_UNITS_PER_STEP / p.px_per_step
/** Evita guardar -0 */
const z = (n: number) => n + 0

/** Parte visible del panel en unidades de muro, relativa a su propio origen. */
function visibleUnits(p: Sized) {
  const r = panelVisibleRect(p as Panel)
  const s = scaleOf(p)
  return { x: r.x * s, y: r.y * s, w: r.w * s, h: r.h * s }
}

/**
 * Colocación automática: paneles en fila según su posición, sin hueco entre ellos
 * y alineados por abajo (el suelo). Punto de partida para ajustar a mano.
 */
export function autoLayout(panels: readonly Panel[]): Record<string, Offset> {
  const sorted = [...panels].sort((a, b) => a.position - b.position)
  const floor = Math.max(0, ...sorted.map((p) => visibleUnits(p).h))
  const result: Record<string, Offset> = {}
  let x = 0
  for (const p of sorted) {
    const v = visibleUnits(p)
    result[p.id] = { offsetX: z(x - v.x), offsetY: z(floor - v.h - v.y) }
    x += v.w
  }
  return result
}

/** Dónde colocar un panel nuevo: a la derecha de los que ya hay, alineado por abajo. */
export function nextPanelOffset(existing: readonly Panel[], panel: Sized): Offset {
  const v = visibleUnits(panel)
  if (existing.length === 0) return { offsetX: z(-v.x), offsetY: z(-v.y) }
  const b = wallBounds(existing)
  return { offsetX: z(b.x + b.w - v.x), offsetY: z(b.y + b.h - v.h - v.y) }
}

export function withOffsets(panels: readonly Panel[], offsets: Readonly<Record<string, Offset>>): Panel[] {
  return panels.map((p) => (offsets[p.id] ? {
    ...p,
    offset_x: offsets[p.id]!.offsetX,
    offset_y: offsets[p.id]!.offsetY,
    ...(offsets[p.id]!.rotation === undefined && offsets[p.id]!.cuts === undefined ? {} : { joint: jointOf(p, offsets[p.id]!) }),
    ...(offsets[p.id]!.pxPerStep === undefined ? {} : { px_per_step: offsets[p.id]!.pxPerStep! }),
  } : p))
}

/** `joint` con el giro y los cortes nuevos, sin perder lo que ya tuviera */
export function jointOf(p: Pick<Panel, 'joint'>, o: Offset) {
  const old = (p.joint && typeof p.joint === 'object' && !Array.isArray(p.joint) ? p.joint : {}) as Record<string, unknown>
  return { ...old, ...(o.rotation === undefined ? {} : { rotation: o.rotation }), ...(o.cuts === undefined ? {} : { cuts: o.cuts }) }
}

/** Ancho del fundido a cada lado del corte, en unidades de muro (¼ de hueco de rejilla) */
export const FADE_UNITS = 25
/** Desvío medio (unidades de muro) a partir del cual se avisa de que las fotos no encajan bien */
export const FIT_WARNING_UNITS = 15

/** Coloca B sobre A por los pares de presas comunes (`a` en px de A, `b` en px de B). */
export function alignPanel(a: Panel, pairs: readonly { a: Point; b: Point }[]): { offset: Offset; error: number } | null {
  const fit = fitSimilarity(pairs.map((p) => ({ from: p.b, to: panelToWall(p.a, panelPlacement(a)) })))
  if (!fit || fit.scale < 1e-6) return null
  return {
    offset: { offsetX: fit.offsetX, offsetY: fit.offsetY, rotation: Math.round(fit.angle * 100) / 100, pxPerStep: WALL_UNITS_PER_STEP / fit.scale },
    error: fit.error,
  }
}

const centerOf = (p: Panel) => {
  const r = panelVisibleRect(p)
  return panelToWall({ x: r.x + r.w / 2, y: r.y + r.h / 2 }, panelPlacement(p))
}

/**
 * Cortes de A y B por una línea (en unidades de muro) que pasa por `pivot`, perpendicular a la
 * dirección de A a B, movida `shift` hacia B y girada `turn` grados. Se funde el que va encima.
 */
export function joinCuts(a: Panel, b: Panel, pivot: Point, shift: number, turn: number, bOnTop: boolean): { a: Cut; b: Cut } {
  const ca = centerOf(a)
  const cb = centerOf(b)
  const len = Math.hypot(cb.x - ca.x, cb.y - ca.y)
  // Con los centros juntos no hay dirección: corte vertical
  const dir = len > 1e-6 ? { x: (cb.x - ca.x) / len, y: (cb.y - ca.y) / len } : { x: 1, y: 0 }
  const along = rotate({ x: -dir.y, y: dir.x }, turn)
  const p0 = { x: pivot.x + dir.x * shift, y: pivot.y + dir.y * shift }
  let line = { a: p0, b: { x: p0.x + along.x * 100, y: p0.y + along.y * 100 } }
  if (sideOf(line, ca) < 0) line = { a: line.b, b: line.a }
  const inPanel = (p: Panel, l: { a: Point; b: Point }) => ({ a: wallToPanel(l.a, panelPlacement(p)), b: wallToPanel(l.b, panelPlacement(p)) })
  /** Contorno de `from` en px de `to` */
  const shapeIn = (from: Panel, to: Panel) => panelShape(from).map((q) => wallToPanel(panelToWall(q, panelPlacement(from)), panelPlacement(to)))
  return {
    a: { with: b.id, ...inPanel(a, line), fade: FADE_UNITS / panelPlacement(a).scale, partner: shapeIn(b, a), ...(bOnTop ? {} : { soft: true }) },
    b: { with: a.id, ...inPanel(b, { a: line.b, b: line.a }), fade: FADE_UNITS / panelPlacement(b).scale, partner: shapeIn(a, b), ...(bOnTop ? { soft: true } : {}) },
  }
}
