import type { Point } from '../geometry/homography.ts'

export type Box = { x0: number; y0: number; x1: number; y1: number }
export type Crop = { x: number; y: number; side: number }

/** Lado del recorte que procesa el codificador (px) */
export const TILE_SIZE = 1024
/** Paso de la rejilla de recortes a resolución nativa (px) */
export const TILE_STRIDE = 700
/** Por encima de este lado (px) la caja recibe un recorte propio */
export const BIG_BOX = 600
/** Ampliación de la caja que se pide al segmentador, respecto a su lado mayor */
export const BOX_PAD = 0.03
/** Máximo de vértices del contorno final */
export const MAX_POINTS = 48
/** Puntuación mínima de la máscara */
export const MIN_SCORE = 0.75
/** Área mínima de la mancha respecto a la elipse inscrita en la caja */
export const MIN_AREA_RATIO = 0.3
/** Área máxima de la mancha respecto a la elipse inscrita en la caja */
export const MAX_AREA_RATIO = 1.3

const MIN_BLOB_PX = 8
const DIRS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]] as const

/**
 * Recorte que le toca a cada caja. Las cajas pequeñas usan una rejilla fija a
 * resolución nativa, y se desplaza si la caja ampliada no cabe entera; las grandes,
 * un recorte propio centrado en la caja.
 */
export function cropFor(box: Box, width: number, height: number): Crop {
  const bw = box.x1 - box.x0
  const bh = box.y1 - box.y0
  const cx = (box.x0 + box.x1) / 2
  const cy = (box.y0 + box.y1) / 2
  if (Math.max(bw, bh) > BIG_BOX) {
    const side = Math.round(Math.max(bw, bh) * 1.5)
    return { x: Math.round(cx - side / 2), y: Math.round(cy - side / 2), side }
  }
  const pad = BOX_PAD * Math.max(bw, bh)
  const place = (lo: number, hi: number, total: number) => {
    const max = Math.max(0, total - TILE_SIZE)
    const clamp = (v: number) => Math.min(max, Math.max(0, v))
    const centre = (lo + hi) / 2 - TILE_SIZE / 2
    const grid = clamp(Math.round(centre / TILE_STRIDE) * TILE_STRIDE)
    const fits = grid <= Math.max(0, lo - pad) && grid + TILE_SIZE >= Math.min(total, hi + pad)
    return fits ? grid : clamp(Math.round(centre))
  }
  return { x: place(box.x0, box.x1, width), y: place(box.y0, box.y1, height), side: TILE_SIZE }
}

/** Índices de la mayor mancha conectada (4-vecinos) de la máscara. */
function largestBlob(mask: Uint8Array, w: number, h: number): number[] {
  const seen = new Uint8Array(w * h)
  let best: number[] = []
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i] || seen[i]) continue
    const comp = [i]
    seen[i] = 1
    for (let k = 0; k < comp.length; k++) {
      const p = comp[k]!
      const x = p % w
      const y = (p - x) / w
      const neighbours = [
        x > 0 ? p - 1 : -1,
        x < w - 1 ? p + 1 : -1,
        y > 0 ? p - w : -1,
        y < h - 1 ? p + w : -1,
      ]
      for (const q of neighbours) {
        if (q >= 0 && mask[q] && !seen[q]) {
          seen[q] = 1
          comp.push(q)
        }
      }
    }
    if (comp.length > best.length) best = comp
  }
  return best
}

/**
 * Recorre el borde exterior de la mancha (vecindad de Moore). Termina al ir a repetir el primer
 * paso desde el inicial (criterio de Jacob): si el inicial une dos lóbulos, pasa por él dos veces.
 */
export function traceBorder(blob: number[], w: number, h: number): Point[] {
  const inside = new Uint8Array(w * h)
  for (const p of blob) inside[p] = 1
  const at = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && inside[y * w + x] === 1

  let start = blob[0]!
  for (const p of blob) if (p < start) start = p
  const sx = start % w
  const sy = (start - sx) / w
  let x = sx
  let y = sy
  let d = 6
  let firstDir = -1
  const out: Point[] = []
  for (let n = 0; n < blob.length * 4 + 8; n++) {
    let found = false
    for (let k = 0; k < 8; k++) {
      const nd = (d + 6 + k) % 8
      const [dx, dy] = DIRS[nd]!
      if (at(x + dx, y + dy)) {
        d = nd
        found = true
        break
      }
    }
    if (found && x === sx && y === sy) {
      if (d === firstDir) break
      if (firstDir < 0) firstDir = d
    }
    out.push({ x, y })
    if (!found) break
    const [dx, dy] = DIRS[d]!
    x += dx
    y += dy
  }
  return out
}

/** Douglas-Peucker sobre una polilínea abierta. */
function simplifyOpen(pts: Point[], eps: number): Point[] {
  if (pts.length < 3) return pts
  const a = pts[0]!
  const b = pts[pts.length - 1]!
  const len = Math.hypot(b.x - a.x, b.y - a.y)
  let max = 0
  let idx = 0
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i]!
    const dist = len < 1e-6
      ? Math.hypot(p.x - a.x, p.y - a.y)
      : Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / len
    if (dist > max) {
      max = dist
      idx = i
    }
  }
  if (max <= eps) return [a, b]
  return [
    ...simplifyOpen(pts.slice(0, idx + 1), eps).slice(0, -1),
    ...simplifyOpen(pts.slice(idx), eps),
  ]
}

/**
 * Douglas-Peucker sobre un anillo cerrado: se parte por el punto más lejano del
 * inicial, para que el primer y el último punto no queden pegados.
 */
function simplifyRing(ring: Point[], eps: number): Point[] {
  if (ring.length < 4) return ring
  const a = ring[0]!
  let far = 0
  let farDist = -1
  for (let i = 1; i < ring.length; i++) {
    const d = Math.hypot(ring[i]!.x - a.x, ring[i]!.y - a.y)
    if (d > farDist) {
      farDist = d
      far = i
    }
  }
  const first = simplifyOpen(ring.slice(0, far + 1), eps)
  const second = simplifyOpen([...ring.slice(far), a], eps)
  return [...first, ...second.slice(1, -1)]
}

/**
 * Convierte una máscara binaria en el contorno de su mayor mancha. Devuelve
 * `null` si la mancha tiene 8 px o menos. `area` son los píxeles de la mancha.
 */
export function maskToPolygon(
  mask: Uint8Array,
  w: number,
  h: number,
): { points: Point[]; area: number } | null {
  const blob = largestBlob(mask, w, h)
  if (blob.length <= MIN_BLOB_PX) return null
  return { points: fewerPoints(traceBorder(blob, w, h), MAX_POINTS), area: blob.length }
}

/** Simplifica un contorno cerrado hasta que tenga como mucho `max` puntos. */
export function fewerPoints(ring: Point[], max: number): Point[] {
  let eps = 1.5
  let simplified = simplifyRing(ring, eps)
  while (simplified.length > max) {
    eps *= 1.3
    simplified = simplifyRing(ring, eps)
  }
  return simplified
}

/** Acepta el contorno de una caja si la puntuación y el área relativa a la elipse inscrita están en rango. */
export function acceptBoxContour(score: number, area: number, box: Box): boolean {
  const ellipse = (Math.PI / 4) * (box.x1 - box.x0) * (box.y1 - box.y0)
  const ratio = area / ellipse
  return score >= MIN_SCORE && ratio >= MIN_AREA_RATIO && ratio <= MAX_AREA_RATIO
}

/**
 * Argumentos de `drawImage` para llevar el recorte a un lienzo de TILE_SIZE² sin pedir nunca píxeles
 * de fuera de la foto: no todos los navegadores recortan igual y las máscaras saldrían desplazadas.
 */
export function tileDraw(crop: Crop, width: number, height: number) {
  const sx = Math.max(0, crop.x)
  const sy = Math.max(0, crop.y)
  const sw = Math.min(width, crop.x + crop.side) - sx
  const sh = Math.min(height, crop.y + crop.side) - sy
  const k = TILE_SIZE / crop.side
  return [sx, sy, sw, sh, (sx - crop.x) * k, (sy - crop.y) * k, sw * k, sh * k] as const
}
