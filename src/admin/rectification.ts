import { applyHomography, computeHomography, type Mat3, type Point, type Quad } from '../lib/geometry/homography.ts'
import { pxPerStep } from '../lib/geometry/scale.ts'
import { MAX_RECTIFIED_SIDE, rectifiedBounds, type Rect } from '../lib/image/rectify.ts'

export type Rectification = {
  /** Resolución de la foto enderezada: px por hueco de rejilla */
  pxPerStep: number
  /** Homografía foto → plano enderezado */
  h: Mat3
  /** Trozo del plano enderezado que se guarda como imagen */
  out: Rect
  /** Las 4 esquinas tocadas, en px de la imagen enderezada guardada */
  cornersOut: Quad
  /** El contorno de la cara, en px de la imagen enderezada guardada (vacío si no se dio) */
  outlineOut: Point[]
}

/**
 * A partir de los 4 insertos tocados (arriba-izq, arriba-der, abajo-der, abajo-izq) y de los
 * huecos de rejilla entre ellos, calcula cómo enderezar la foto sin perder resolución.
 *
 * Con el contorno de la cara (px de la foto original), la imagen guardada es justo lo que lo
 * envuelve, reduciendo la resolución si hace falta: así nunca se recorta la pared, aunque los
 * 4 insertos formen un rectángulo pequeño. `rotation` (radianes) gira el resultado.
 */
export function buildRectification(
  corners: Quad, cols: number, rows: number, srcW: number, srcH: number,
  outline: readonly Point[] = [], rotation = 0,
): Rectification {
  let s = pxPerStep(corners, cols, rows)
  const dst: Quad = [{ x: 0, y: 0 }, { x: cols * s, y: 0 }, { x: cols * s, y: rows * s }, { x: 0, y: rows * s }]
  let h = computeHomography(corners, dst)
  let out: Rect

  if (outline.length < 3) {
    out = rectifiedBounds(h, srcW, srcH, { x: 0, y: 0, w: cols * s, h: rows * s })
  } else {
    if (outline.some((p) => h[6] * p.x + h[7] * p.y + h[8] <= 1e-9)) {
      throw new RangeError('El contorno pasa del horizonte de la pared')
    }
    const cos = Math.cos(rotation)
    const sin = Math.sin(rotation)
    const turned = outline.map((p) => applyHomography(h, p)).map((p) => ({ x: cos * p.x - sin * p.y, y: sin * p.x + cos * p.y }))
    const xs = turned.map((p) => p.x)
    const ys = turned.map((p) => p.y)
    const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))
    const k = Math.min(1, (MAX_RECTIFIED_SIDE - 2) / span)
    // Girar y reducir después de enderezar: [k·R] · h
    const row = (a: number, b: number) => [0, 1, 2].map((i) => k * (a * h[i]! + b * h[3 + i]!))
    h = [...row(cos, -sin), ...row(sin, cos), h[6], h[7], h[8]] as unknown as Mat3
    s *= k
    const x = Math.floor(Math.min(...xs) * k)
    const y = Math.floor(Math.min(...ys) * k)
    out = { x, y, w: Math.ceil(Math.max(...xs) * k) - x, h: Math.ceil(Math.max(...ys) * k) - y }
  }

  const toOut = (c: Point) => {
    const p = applyHomography(h, c)
    return { x: p.x - out.x, y: p.y - out.y }
  }
  return { pxPerStep: s, h, out, cornersOut: corners.map(toOut) as Quad, outlineOut: outline.map(toOut) }
}

export function scalePoints(points: readonly Point[], factor: number): Point[] {
  return points.map((p) => ({ x: p.x * factor, y: p.y * factor }))
}

export function nextPosition(panels: readonly { position: number }[]): number {
  return panels.reduce((max, p) => Math.max(max, p.position), 0) + 1
}
