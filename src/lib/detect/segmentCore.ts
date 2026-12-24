// Contornos de presas a partir de un segmentador (el modelo se inyecta: aquí no hay onnx ni DOM).
import type { Point } from '../geometry/homography.ts'
import { distanceToShape, type HoldShape } from '../geometry/shapes.ts'
import {
  acceptBoxContour, BOX_PAD, cropFor, maskToPolygon, MIN_SCORE, TILE_SIZE, type Box, type Crop,
} from './contour.ts'

/** En px del recorte ya escalado a TILE_SIZE */
export type Prompt = { box: Box } | { point: Point }
export type Encode = (crop: Crop) => Promise<unknown>
/** La máscara es de TILE_SIZE², con ceros y unos */
export type Decode = (embedding: unknown, prompt: Prompt) => Promise<{ mask: Uint8Array; score: number }>

/** Recuerda la codificación de las últimas `max` zonas entre peticiones: es casi todo lo que tarda un contorno */
export function rememberCrops(max: number) {
  const seen = new Map<string, unknown>()
  return (image: number, encode: Encode): Encode => async (crop) => {
    const key = `${image}:${crop.x},${crop.y},${crop.side}`
    const embedding = seen.get(key) ?? await encode(crop)
    // Se vuelve a poner al final: la primera es la que lleva más tiempo sin usarse
    seen.delete(key)
    seen.set(key, embedding)
    if (seen.size > max) seen.delete(seen.keys().next().value!)
    return embedding
  }
}

type Size = { width: number; height: number }
type Ellipse = Extract<HoldShape, { type: 'ellipse' }>

/** Margen alrededor de la caja ampliada fuera del cual se descarta la máscara */
const MASK_MARGIN = 0.08
/** Lado del segundo recorte al tocar un punto, si la presa no cabe en su zona */
const WIDE_SIDE = 1400
/** Área máxima del contorno de un toque respecto al recorte */
const MAX_POINT_AREA = 0.5
/** Área mínima (px² de la imagen) del contorno de un toque: por debajo es ruido, como un tornillo */
const MIN_POINT_AREA = 400

function boxOf(s: Ellipse): Box {
  const rad = (s.rot * Math.PI) / 180
  const hw = Math.hypot(s.rx * Math.cos(rad), s.ry * Math.sin(rad))
  const hh = Math.hypot(s.rx * Math.sin(rad), s.ry * Math.cos(rad))
  return { x0: s.cx - hw, y0: s.cy - hh, x1: s.cx + hw, y1: s.cy + hh }
}

/** Borra (en la propia máscara) lo que cae fuera de la caja con margen */
function clipMask(mask: Uint8Array, box: Box): void {
  const mx = (box.x1 - box.x0) * MASK_MARGIN
  const my = (box.y1 - box.y0) * MASK_MARGIN
  const x0 = Math.max(0, Math.floor(box.x0 - mx))
  const x1 = Math.min(TILE_SIZE, Math.ceil(box.x1 + mx))
  const y0 = Math.max(0, Math.floor(box.y0 - my))
  const y1 = Math.min(TILE_SIZE, Math.ceil(box.y1 + my))
  for (let y = 0; y < TILE_SIZE; y++) {
    const row = y * TILE_SIZE
    if (y < y0 || y >= y1) {
      mask.fill(0, row, row + TILE_SIZE)
    } else {
      mask.fill(0, row, row + x0)
      mask.fill(0, row + x1, row + TILE_SIZE)
    }
  }
}

const toImage = (points: Point[], crop: Crop): Point[] => {
  const k = TILE_SIZE / crop.side
  return points.map((p) => ({ x: p.x / k + crop.x, y: p.y / k + crop.y }))
}

async function contourBox(
  shape: Ellipse, crop: Crop, embedding: unknown, decode: Decode,
): Promise<HoldShape> {
  const box = boxOf(shape)
  const k = TILE_SIZE / crop.side
  const pad = BOX_PAD * Math.max(box.x1 - box.x0, box.y1 - box.y0)
  const local: Box = {
    x0: (box.x0 - pad - crop.x) * k,
    y0: (box.y0 - pad - crop.y) * k,
    x1: (box.x1 + pad - crop.x) * k,
    y1: (box.y1 + pad - crop.y) * k,
  }
  const { mask, score } = await decode(embedding, { box: local })
  clipMask(mask, local)
  const polygon = maskToPolygon(mask, TILE_SIZE, TILE_SIZE)
  if (!polygon || polygon.points.length < 3) return shape
  if (!acceptBoxContour(score, polygon.area / (k * k), box)) return shape
  return { type: 'polygon', points: toImage(polygon.points, crop) }
}

/**
 * Cambia cada elipse por el contorno de su presa; si el resultado no es fiable se queda la elipse.
 * Devuelve la misma cantidad de formas y en el mismo orden. Cada recorte se codifica una sola vez.
 */
export async function segmentShapes(
  shapes: HoldShape[],
  size: Size,
  encode: Encode,
  decode: Decode,
  onProgress?: (done: number, total: number) => void,
): Promise<HoldShape[]> {
  const groups = new Map<string, { crop: Crop; items: { index: number; shape: Ellipse }[] }>()
  shapes.forEach((shape, index) => {
    if (shape.type !== 'ellipse') return
    const crop = cropFor(boxOf(shape), size.width, size.height)
    const key = `${crop.x},${crop.y},${crop.side}`
    const group = groups.get(key) ?? { crop, items: [] }
    group.items.push({ index, shape })
    groups.set(key, group)
  })

  const out = [...shapes]
  let done = 0
  for (const { crop, items } of groups.values()) {
    const embedding = await encode(crop)
    for (const { index, shape } of items) {
      out[index] = await contourBox(shape, crop, embedding, decode)
    }
    onProgress?.(++done, groups.size)
  }
  return out
}

/**
 * Contorno de la presa que hay en un punto de la imagen, o `null` si no se ve ninguna con claridad.
 * Usa la zona de la rejilla que le toca, la misma que las cajas: si ya está calculada, sale al momento.
 * Si la máscara se sale de ella, se repite una vez con un recorte mayor centrado en el punto.
 */
export async function segmentPoint(
  point: Point, size: Size, encode: Encode, decode: Decode,
): Promise<HoldShape | null> {
  // Un toque fuera de la foto no es una presa
  if (point.x < 0 || point.y < 0 || point.x > size.width || point.y > size.height) return null

  const zone = cropFor({ x0: point.x, y0: point.y, x1: point.x, y1: point.y }, size.width, size.height)
  const wide: Crop = { x: Math.round(point.x - WIDE_SIDE / 2), y: Math.round(point.y - WIDE_SIDE / 2), side: WIDE_SIDE }
  for (const crop of [zone, wide]) {
    const k = TILE_SIZE / crop.side
    const local = { x: (point.x - crop.x) * k, y: (point.y - crop.y) * k }
    const { mask, score } = await decode(await encode(crop), { point: local })
    const polygon = maskToPolygon(mask, TILE_SIZE, TILE_SIZE)
    if (!polygon) return null

    const touchesEdge = polygon.points.some(
      (p) => p.x <= 0 || p.y <= 0 || p.x >= TILE_SIZE - 1 || p.y >= TILE_SIZE - 1,
    )
    if (touchesEdge && crop === zone) continue

    const shape: HoldShape = { type: 'polygon', points: toImage(polygon.points, crop) }
    const ok = score >= MIN_SCORE
      && polygon.points.length >= 3
      && polygon.area <= TILE_SIZE * TILE_SIZE * MAX_POINT_AREA
      && polygon.area / (k * k) >= MIN_POINT_AREA
      && distanceToShape(point, shape) === 0
    return ok ? shape : null
  }
  return null
}
