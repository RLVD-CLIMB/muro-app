import { applyHomography, computeHomography, type Mat3, type Point, type Quad } from '../lib/geometry/homography.ts'
import { MAX_RECTIFIED_SIDE, type Rect } from '../lib/image/rectify.ts'

/** Alto con el que se dibuja cada cara en el muro, en unidades de 100: así salen todas parejas */
export const FACE_STEPS = 20

export type Rectification = {
  /** Escala por defecto: px de la imagen por cada 100 unidades de muro */
  pxPerStep: number
  /** Homografía foto → plano enderezado */
  h: Mat3
  /** Trozo del plano enderezado que se guarda como imagen */
  out: Rect
  /** El contorno de la cara, en px de la imagen guardada */
  outlineOut: Point[]
}

/** Las 4 esquinas (arriba-izq, arriba-der, abajo-der, abajo-izq) del rectángulo que envuelve el contorno */
export function boundingQuad(outline: readonly Point[]): Quad {
  const xs = outline.map((p) => p.x)
  const ys = outline.map((p) => p.y)
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  return [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }]
}

const length = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y)

/**
 * Endereza a ojo: `quad` pasa a ser un rectángulo de su mismo ancho y alto medios (sin medir nada).
 * Si es el rectángulo que envuelve el contorno, la foto queda tal cual. La imagen guardada es lo que
 * envuelve el contorno, reducida si hace falta: nunca se recorta la cara.
 */
export function buildRectification(quad: Quad, outline: readonly Point[]): Rectification {
  const [tl, tr, br, bl] = quad
  const w = (length(tl, tr) + length(bl, br)) / 2
  const h0 = (length(tl, bl) + length(tr, br)) / 2
  let h = computeHomography(quad, [tl, { x: tl.x + w, y: tl.y }, { x: tl.x + w, y: tl.y + h0 }, { x: tl.x, y: tl.y + h0 }])
  if (outline.some((p) => h[6] * p.x + h[7] * p.y + h[8] <= 1e-9)) {
    throw new RangeError('El contorno pasa del horizonte de la pared')
  }
  const flat = outline.map((p) => applyHomography(h, p))
  const xs = flat.map((p) => p.x)
  const ys = flat.map((p) => p.y)
  const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))
  const k = Math.min(1, (MAX_RECTIFIED_SIDE - 2) / span)
  h = h.map((v, i) => (i < 6 ? v * k : v)) as unknown as Mat3
  const x = Math.floor(Math.min(...xs) * k)
  const y = Math.floor(Math.min(...ys) * k)
  const out = { x, y, w: Math.ceil(Math.max(...xs) * k) - x, h: Math.ceil(Math.max(...ys) * k) - y }
  const outlineOut = outline.map((c) => {
    const p = applyHomography(h, c)
    return { x: p.x - out.x, y: p.y - out.y }
  })
  return { pxPerStep: out.h / FACE_STEPS, h, out, outlineOut }
}

export function scalePoints(points: readonly Point[], factor: number): Point[] {
  return points.map((p) => ({ x: p.x * factor, y: p.y * factor }))
}

export function nextPosition(panels: readonly { position: number }[]): number {
  return panels.reduce((max, p) => Math.max(max, p.position), 0) + 1
}
