// Pegar un punto al inserto (agujero oscuro) más cercano, para acertar sin pulso de cirujano.
import type { Point } from '../lib/geometry/homography.ts'

/**
 * Centro de la mancha oscura pequeña más cercana al centro de un recorte en grises (side × side),
 * o `null` si no hay ninguna clara.
 */
export function findInsert(gray: ArrayLike<number>, side: number): Point | null {
  const sorted = Array.from(gray).sort((a, b) => a - b)
  const median = sorted[sorted.length >> 1]!
  const limit = sorted[0]! + (median - sorted[0]!) * 0.4
  if (median - sorted[0]! < 30) return null
  const seen = new Uint8Array(side * side)
  const centre = (side - 1) / 2
  let best: Point | null = null
  let bestDist = Infinity
  for (let start = 0; start < gray.length; start++) {
    if (seen[start] || gray[start]! > limit) continue
    const blob = [start]
    seen[start] = 1
    for (let i = 0; i < blob.length; i++) {
      const p = blob[i]!
      const x = p % side
      for (const q of [x > 0 ? p - 1 : -1, x < side - 1 ? p + 1 : -1, p - side, p + side]) {
        if (q >= 0 && q < gray.length && !seen[q] && gray[q]! <= limit) {
          seen[q] = 1
          blob.push(q)
        }
      }
    }
    const xs = blob.map((p) => p % side)
    const ys = blob.map((p) => Math.floor(p / side))
    const w = Math.max(...xs) - Math.min(...xs) + 1
    const h = Math.max(...ys) - Math.min(...ys) + 1
    // Un inserto es pequeño y más o menos redondo: ni una sombra alargada ni una presa
    if (blob.length < 4 || w > side / 3 || h > side / 3 || Math.max(w, h) > 2 * Math.min(w, h)) continue
    const c = { x: xs.reduce((a, b) => a + b, 0) / blob.length, y: ys.reduce((a, b) => a + b, 0) / blob.length }
    const d = Math.hypot(c.x - centre, c.y - centre)
    if (d < bestDist) {
      best = c
      bestDist = d
    }
  }
  return best
}

/** El punto llevado al inserto cercano de la foto; si no hay, el mismo punto. */
export function snapToInsert(bitmap: ImageBitmap, p: Point): Point {
  const radius = Math.max(8, Math.round(bitmap.width / 150))
  const side = radius * 2 + 1
  const g = typeof OffscreenCanvas === 'undefined' ? null : new OffscreenCanvas(side, side).getContext('2d')
  if (!g) return p
  const x0 = Math.round(p.x) - radius
  const y0 = Math.round(p.y) - radius
  g.drawImage(bitmap, x0, y0, side, side, 0, 0, side, side)
  const rgba = g.getImageData(0, 0, side, side).data
  const gray = Array.from({ length: side * side }, (_, i) => 0.3 * rgba[i * 4]! + 0.6 * rgba[i * 4 + 1]! + 0.1 * rgba[i * 4 + 2]!)
  const found = findInsert(gray, side)
  return found ? { x: x0 + found.x, y: y0 + found.y } : p
}
