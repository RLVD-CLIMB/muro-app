// Funciones puras para preparar la imagen e interpretar la salida del detector de presas
// (YOLOv8 de una sola clase: "presa").
import type { Point } from '../geometry/homography.ts'
import { distanceToShape, type HoldShape } from '../geometry/shapes.ts'

export type Letterbox = { size: number; scale: number; padX: number; padY: number; drawW: number; drawH: number }

/** Caja detectada en px de la imagen original (centro, ancho, alto) con su puntuación 0..1 */
export type Box = { cx: number; cy: number; w: number; h: number; score: number }

/** Cómo encajar una imagen srcW×srcH en un cuadrado size×size sin deformarla (relleno centrado). */
export function letterbox(srcW: number, srcH: number, size: number): Letterbox {
  const scale = Math.min(size / srcW, size / srcH)
  const drawW = Math.round(srcW * scale)
  const drawH = Math.round(srcH * scale)
  return { size, scale, padX: Math.floor((size - drawW) / 2), padY: Math.floor((size - drawH) / 2), drawW, drawH }
}

/**
 * Lee la salida [1, 5, N] (filas: cx, cy, w, h, puntuación, en px de la entrada del modelo)
 * y devuelve las cajas por encima del umbral en px de la imagen original.
 */
export function decodeYolo(data: Float32Array | number[], dims: readonly number[], lb: Letterbox, scoreThreshold = 0.25): Box[] {
  if (dims.length !== 3 || dims[1] !== 5) throw new Error(`Salida del modelo inesperada: [${dims.join(', ')}]`)
  const n = dims[2]!
  const boxes: Box[] = []
  for (let i = 0; i < n; i++) {
    const score = data[4 * n + i]!
    if (score < scoreThreshold) continue
    boxes.push({
      cx: (data[i]! - lb.padX) / lb.scale,
      cy: (data[n + i]! - lb.padY) / lb.scale,
      w: data[2 * n + i]! / lb.scale,
      h: data[3 * n + i]! / lb.scale,
      score,
    })
  }
  return boxes
}

export function iou(a: Box, b: Box): number {
  const x1 = Math.max(a.cx - a.w / 2, b.cx - b.w / 2)
  const y1 = Math.max(a.cy - a.h / 2, b.cy - b.h / 2)
  const x2 = Math.min(a.cx + a.w / 2, b.cx + b.w / 2)
  const y2 = Math.min(a.cy + a.h / 2, b.cy + b.h / 2)
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1)
  const union = a.w * a.h + b.w * b.h - inter
  return union > 0 ? inter / union : 0
}

/** Supresión de no máximos: de cada grupo de cajas muy solapadas, se queda la de más puntuación. */
export function nms(boxes: readonly Box[], iouThreshold = 0.45): Box[] {
  const sorted = [...boxes].sort((a, b) => b.score - a.score)
  const kept: Box[] = []
  for (const b of sorted) {
    if (kept.every((k) => iou(k, b) <= iouThreshold)) kept.push(b)
  }
  return kept
}

/** Cada caja → elipse inscrita; se descartan las que tienen el centro fuera del contorno del panel. */
export function boxesToShapes(boxes: readonly Box[], outline: readonly Point[]): HoldShape[] {
  const polygon: HoldShape | null = outline.length >= 3 ? { type: 'polygon', points: [...outline] } : null
  return boxes
    .filter((b) => !polygon || distanceToShape({ x: b.cx, y: b.cy }, polygon) === 0)
    .map((b) => ({ type: 'ellipse', cx: b.cx, cy: b.cy, rx: b.w / 2, ry: b.h / 2, rot: 0 }))
}

/** Las `n` presas de las que el detector está menos seguro, la menos segura primero */
export const leastSure = (boxes: readonly Box[], outline: readonly Point[], n: number): HoldShape[] =>
  boxesToShapes([...boxes].sort((a, b) => a.score - b.score), outline).slice(0, n)

/**
 * Separa las cajas seguras (puntuación >= `accept`) de las candidatas a sugerencia: de puntuación baja (>= `anySize`,
 * o >= `minScore` si son grandes) y cuyo centro no cae dentro de una caja segura (serían la misma presa repetida).
 */
export function splitCandidates(
  boxes: readonly Box[], accept: number, minScore: number, minSide: number, anySize: number,
): { accepted: Box[]; candidates: Box[] } {
  const accepted = boxes.filter((b) => b.score >= accept)
  const inside = (b: Box, o: Box) => Math.abs(b.cx - o.cx) <= o.w / 2 && Math.abs(b.cy - o.cy) <= o.h / 2
  const candidates: Box[] = []
  // De mayor a menor puntuación: si dos cajas son la misma presa (una dentro de la otra), se queda la mejor
  for (const b of [...boxes].sort((x, y) => y.score - x.score)) {
    // Grande de verdad (lado menor ≥ minSide) o larga y fina (regletas, presas alargadas: largo ≥ 300 y grosor ≥ 60)
    const big = Math.min(b.w, b.h) >= minSide || (Math.max(b.w, b.h) >= 300 && Math.min(b.w, b.h) >= 60)
    if (b.score < accept && b.score >= minScore && (b.score >= anySize || big)
      && !accepted.some((a) => inside(b, a)) && !candidates.some((c) => inside(b, c))) candidates.push(b)
  }
  return { accepted, candidates }
}

const f32 = new Float32Array(1)
const u32 = new Uint32Array(f32.buffer)

/** float32 → bits de un float16 (redondeo al más cercano; valores fuera de rango, a infinito) */
export function floatToHalf(value: number): number {
  f32[0] = value
  const x = u32[0]!
  const sign = (x >>> 16) & 0x8000
  const exp = (x >>> 23) & 0xff
  let mant = x & 0x7fffff
  if (exp === 0xff) return sign | 0x7c00 | (mant ? 0x200 : 0)
  const e = exp - 127 + 15
  if (e >= 0x1f) return sign | 0x7c00
  if (e <= 0) {
    if (e < -10) return sign
    mant |= 0x800000
    const shift = 14 - e
    const half = mant >> shift
    return sign | (half + ((mant >> (shift - 1)) & 1))
  }
  const half = sign | (e << 10) | (mant >> 13)
  return half + ((mant >> 12) & 1)
}

/** Bits de un float16 → número */
export function halfToFloat(h: number): number {
  const sign = h & 0x8000 ? -1 : 1
  const exp = (h >> 10) & 0x1f
  const mant = h & 0x3ff
  if (exp === 0) return sign * mant * 2 ** -24
  if (exp === 0x1f) return mant ? NaN : sign * Infinity
  return sign * (1 + mant / 1024) * 2 ** (exp - 15)
}
