// Unir un panel nuevo con el anterior por su arista común, para que la pared se vea continua.
import type { Panel } from '../data/walls.ts'
import { applyHomography, computeHomography, type Point, type Quad } from '../lib/geometry/homography.ts'
import { WALL_UNITS_PER_STEP } from '../lib/geometry/scale.ts'
import { buildRectification, type Rectification } from './rectification.ts'

/** Vértices del contorno a menos de esta parte del largo de la arista se pegan a ella */
const SNAP = 0.04
/** Solape (unidades de muro) para que no quede una rendija entre los dos paneles */
const OVERLAP = 6

export type Seam = [Point, Point]

export type Joined = { rect: Rectification; outline: Point[]; pxPerStep: number; offsetX: number; offsetY: number }

type Source = { corners: Quad; cols: number; rows: number; srcW: number; srcH: number; outline: Point[] }

const angle = (a: Point, b: Point) => Math.atan2(b.y - a.y, b.x - a.x)
const length = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y)

/** Los puntos del contorno cercanos a la arista se llevan a ella, un poco metidos en el panel anterior. */
export function snapToSeam(outline: readonly Point[], [a, b]: Seam, overlap: number): Point[] {
  const len = length(a, b)
  const ux = (b.x - a.x) / len
  const uy = (b.y - a.y) / len
  // Normal hacia fuera del panel: la contraria a donde cae el centro de su contorno
  const cx = outline.reduce((t, p) => t + p.x, 0) / outline.length
  const cy = outline.reduce((t, p) => t + p.y, 0) / outline.length
  const side = Math.sign((cx - a.x) * -uy + (cy - a.y) * ux) || 1
  const nx = side * uy
  const ny = side * -ux
  return outline.map((p) => {
    const along = (p.x - a.x) * ux + (p.y - a.y) * uy
    const away = (p.x - a.x) * -uy + (p.y - a.y) * ux
    if (Math.abs(away) > SNAP * len || along < -SNAP * len || along > len * (1 + SNAP)) return p
    return { x: a.x + along * ux + overlap * nx, y: a.y + along * uy + overlap * ny }
  })
}

/**
 * `previous` son los dos puntos de la arista (arriba y abajo) en la imagen del panel anterior;
 * `next`, los mismos dos puntos en la imagen enderezada `base` del nuevo. Devuelve el panel nuevo
 * girado y escalado para que ambos pares coincidan en el muro.
 */
export function joinPanels(prevPanel: Panel, previous: Seam, source: Source, base: Rectification, next: Seam): Joined {
  const wallScale = WALL_UNITS_PER_STEP / prevPanel.px_per_step
  const [A, B] = previous.map((p) => ({ x: prevPanel.offset_x + p.x * wallScale, y: prevPanel.offset_y + p.y * wallScale })) as Seam
  const turn = angle(A, B) - angle(next[0], next[1])

  const { corners, cols, rows, srcW, srcH, outline } = source
  const rect = buildRectification(corners, cols, rows, srcW, srcH, outline, turn)
  // Los puntos tocados, de vuelta a la foto original y de ahí a la imagen ya girada
  const toPhoto = computeHomography(base.cornersOut, corners)
  const [a, b] = next.map((p) => {
    const q = applyHomography(rect.h, applyHomography(toPhoto, p))
    return { x: q.x - rect.out.x, y: q.y - rect.out.y }
  }) as Seam

  // La escala sale de la propia arista: así los dos paneles miden lo mismo en ella
  const pxPerStep = (length(a, b) * WALL_UNITS_PER_STEP) / length(A, B)
  const k = WALL_UNITS_PER_STEP / pxPerStep
  return {
    rect,
    outline: snapToSeam(rect.outlineOut, [a, b], OVERLAP / k),
    pxPerStep,
    offsetX: A.x - a.x * k,
    offsetY: A.y - a.y * k,
  }
}
