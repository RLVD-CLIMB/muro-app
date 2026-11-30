// Ajustes del contorno de una cara que se une a otra.
import type { Point } from '../lib/geometry/homography.ts'
import type { Seam } from '../data/joint.ts'

/** Vértices del contorno a menos de esta parte del largo de la arista se pegan a ella */
const SNAP = 0.12
/** Hueco entre dos caras separadas, en unidades de muro */
export const SEPARATE_GAP = 40
/** Solape (unidades de muro) para que no quede una rendija entre dos caras unidas */
export const OVERLAP = 6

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
