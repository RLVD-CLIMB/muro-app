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

/**
 * Separa las cajas seguras (puntuación >= `accept`) de las candidatas a sugerencia: de puntuación baja pero
 * grandes y cuyo centro no cae dentro de una caja segura (serían la misma presa repetida).
 */
export function splitCandidates(
  boxes: readonly Box[], accept: number, minScore: number, minSide: number,
): { accepted: Box[]; candidates: Box[] } {
  const accepted = boxes.filter((b) => b.score >= accept)
  const inside = (b: Box, o: Box) => Math.abs(b.cx - o.cx) <= o.w / 2 && Math.abs(b.cy - o.cy) <= o.h / 2
  const candidates = boxes.filter(
    (b) => b.score < accept && b.score >= minScore && Math.min(b.w, b.h) >= minSide && !accepted.some((a) => inside(b, a)),
  )
  return { accepted, candidates }
}
