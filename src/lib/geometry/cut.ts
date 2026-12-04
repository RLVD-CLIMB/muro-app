import type { Point } from './homography.ts'
import type { HoldShape } from './shapes.ts'

/**
 * Corte de un panel unido a otro (panorámica), en px de su foto. Se ve el lado al que apunta
 * la normal de a→b (ver `sideOf`). La foto sigue `fade` px más allá de la línea; si `soft`,
 * en esa franja se funde con la del vecino (este panel va dibujado encima).
 */
export type Cut = { with: string; a: Point; b: Point; fade: number; soft?: boolean; partner?: Point[] }
// `partner`: contorno del vecino en px de este panel; la franja del fundido no sale de él

/** Distancia con signo a la línea del corte: positiva en el lado que se ve */
export function sideOf({ a, b }: Pick<Cut, 'a' | 'b'>, p: Point): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  return (dx * (p.y - a.y) - dy * (p.x - a.x)) / Math.hypot(dx, dy)
}

/** Recorta un polígono por el corte, dejando además `margin` px del otro lado (Sutherland–Hodgman) */
export function clipByCut(poly: readonly Point[], cut: Pick<Cut, 'a' | 'b'>, margin = 0): Point[] {
  const out: Point[] = []
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length]!
    const dp = sideOf(cut, p) + margin
    const dq = sideOf(cut, q) + margin
    if (dp >= 0) out.push(p)
    if ((dp >= 0) !== (dq >= 0)) {
      const t = dp / (dp - dq)
      out.push({ x: p.x + t * (q.x - p.x), y: p.y + t * (q.y - p.y) })
    }
  })
  return out
}

/** Área con signo (positiva si el interior queda en el lado positivo de cada borde, ver `sideOf`) */
const signedArea = (poly: readonly Point[]) =>
  poly.reduce((t, p, i) => { const q = poly[(i + 1) % poly.length]!; return t + p.x * q.y - q.x * p.y }, 0) / 2

/** Recorta un polígono por otro convexo (el contorno de una cara) */
export function clipToConvex(poly: readonly Point[], clip: readonly Point[]): Point[] {
  const ring = signedArea(clip) < 0 ? [...clip].reverse() : clip
  return ring.reduce<Point[]>((out, a, i) => (out.length ? clipByCut(out, { a, b: ring[(i + 1) % ring.length]! }) : out), [...poly])
}

/** Triángulos de un polígono simple, convexo o no (por orejas), para recortar con `clipToConvex` */
export function triangulate(poly: readonly Point[]): Point[][] {
  const pts = signedArea(poly) < 0 ? [...poly].reverse() : [...poly]
  const turn = (a: Point, b: Point, c: Point) => (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)
  const tris: Point[][] = []
  while (pts.length > 3) {
    const n = pts.length
    const i = pts.findIndex((b, k) => {
      const a = pts[(k + n - 1) % n]!
      const c = pts[(k + 1) % n]!
      return turn(a, b, c) > 0 && !pts.some((p) => p !== a && p !== b && p !== c && turn(a, b, p) >= 0 && turn(b, c, p) >= 0 && turn(c, a, p) >= 0)
    })
    if (i < 0) break // contorno raro (se corta a sí mismo): se deja lo que queda tal cual
    tris.push([pts[(i + n - 1) % n]!, pts[i]!, pts[(i + 1) % n]!])
    pts.splice(i, 1)
  }
  return [...tris, pts]
}

export const shapeCenter = (s: HoldShape): Point => s.type === 'ellipse'
  ? { x: s.cx, y: s.cy }
  : { x: s.points.reduce((t, p) => t + p.x, 0) / s.points.length, y: s.points.reduce((t, p) => t + p.y, 0) / s.points.length }

/** Extremos del degradado del fundido: transparente en el primero, opaco en el segundo */
export function fadeLine({ a, b, fade }: Cut): [Point, Point] {
  const len = Math.hypot(b.x - a.x, b.y - a.y)
  const n = { x: (-(b.y - a.y) / len) * fade, y: ((b.x - a.x) / len) * fade }
  return [{ x: a.x - n.x, y: a.y - n.y }, { x: a.x + n.x, y: a.y + n.y }]
}

/**
 * Semejanza (giro, escala y traslado) que mejor lleva cada `from` a su `to`, por mínimos cuadrados.
 * `to ≈ rotate(from · scale, angle) + offset`, igual que `panelToWall`. `error`: distancia media que queda.
 * null si los `from` coinciden todos (p. ej. la misma presa tocada dos veces): no hay giro ni escala.
 */
export function fitSimilarity(pairs: readonly { from: Point; to: Point }[]) {
  const n = pairs.length
  const mf = { x: pairs.reduce((t, p) => t + p.from.x, 0) / n, y: pairs.reduce((t, p) => t + p.from.y, 0) / n }
  const mt = { x: pairs.reduce((t, p) => t + p.to.x, 0) / n, y: pairs.reduce((t, p) => t + p.to.y, 0) / n }
  // Con números complejos: c = Σ (t−t̄)·conj(f−f̄) / Σ |f−f̄|²
  let re = 0
  let im = 0
  let den = 0
  for (const { from, to } of pairs) {
    const fx = from.x - mf.x, fy = from.y - mf.y, tx = to.x - mt.x, ty = to.y - mt.y
    re += tx * fx + ty * fy
    im += ty * fx - tx * fy
    den += fx * fx + fy * fy
  }
  if (den < 1e-9) return null
  const cr = re / den
  const ci = im / den
  const offsetX = mt.x - (cr * mf.x - ci * mf.y)
  const offsetY = mt.y - (ci * mf.x + cr * mf.y)
  const error = pairs.reduce((t, { from, to }) =>
    t + Math.hypot(cr * from.x - ci * from.y + offsetX - to.x, ci * from.x + cr * from.y + offsetY - to.y), 0) / n
  return { scale: Math.hypot(cr, ci), angle: (Math.atan2(ci, cr) * 180) / Math.PI, offsetX, offsetY, error }
}
