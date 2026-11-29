import { applyHomography, computeHomography, type Mat3, type Point, type Quad } from '../lib/geometry/homography.ts'
import { pxPerStep } from '../lib/geometry/scale.ts'
import { rectifiedBounds, type Rect } from '../lib/image/rectify.ts'

export type Rectification = {
  /** Resolución de la foto enderezada: px por hueco de rejilla */
  pxPerStep: number
  /** Homografía foto → plano enderezado */
  h: Mat3
  /** Trozo del plano enderezado que se guarda como imagen */
  out: Rect
  /** Las 4 esquinas tocadas, en px de la imagen enderezada guardada */
  cornersOut: Quad
}

/**
 * A partir de los 4 insertos tocados (arriba-izq, arriba-der, abajo-der, abajo-izq) y de los
 * huecos de rejilla entre ellos, calcula cómo enderezar la foto sin perder resolución.
 */
export function buildRectification(corners: Quad, cols: number, rows: number, srcW: number, srcH: number): Rectification {
  const s = pxPerStep(corners, cols, rows)
  const dst: Quad = [{ x: 0, y: 0 }, { x: cols * s, y: 0 }, { x: cols * s, y: rows * s }, { x: 0, y: rows * s }]
  const h = computeHomography(corners, dst)
  const out = rectifiedBounds(h, srcW, srcH, { x: 0, y: 0, w: cols * s, h: rows * s })
  const cornersOut = corners.map((c) => {
    const p = applyHomography(h, c)
    return { x: p.x - out.x, y: p.y - out.y }
  }) as Quad
  return { pxPerStep: s, h, out, cornersOut }
}

export function scalePoints(points: readonly Point[], factor: number): Point[] {
  return points.map((p) => ({ x: p.x * factor, y: p.y * factor }))
}

export function nextPosition(panels: readonly { position: number }[]): number {
  return panels.reduce((max, p) => Math.max(max, p.position), 0) + 1
}
