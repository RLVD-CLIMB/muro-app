import type { Quad } from './homography.ts'
import { MAX_RECTIFIED_SIDE } from '../image/rectify.ts'

/** Unidad común del muro desplegado: unidades por hueco de rejilla de insertos. */
export const WALL_UNITS_PER_STEP = 100

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(b.x - a.x, b.y - a.y)

/**
 * Resolución (px por hueco de rejilla) con la que guardar la foto enderezada de un panel,
 * para no perder el detalle que tiene la foto original. Se toma la dirección con más
 * detalle y se limita para que `cols*s` y `rows*s` no pasen de `maxSide`.
 */
export function pxPerStep(corners: Quad, cols: number, rows: number, maxSide = MAX_RECTIFIED_SIDE): number {
  for (const n of [cols, rows]) {
    if (!Number.isFinite(n) || n <= 0) throw new RangeError(`Número de huecos no válido: ${n}`)
  }
  const [tl, tr, br, bl] = corners
  const horizontal = (dist(tl, tr) + dist(bl, br)) / 2 / cols
  const vertical = (dist(tl, bl) + dist(tr, br)) / 2 / rows
  const s = Math.max(horizontal, vertical)
  return Math.min(s, maxSide / Math.max(cols, rows))
}
