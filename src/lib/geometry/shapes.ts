import type { Point } from './homography.ts'

/** Forma de una presa en píxeles de la foto enderezada de su panel. `rot` en grados. */
export type HoldShape =
  | { type: 'ellipse'; cx: number; cy: number; rx: number; ry: number; rot: number }
  | { type: 'polygon'; points: Point[] }

/** Punto más cercano del borde de una elipse centrada y sin giro (semiejes a, b), para un punto del primer cuadrante. */
function closestOnEllipse(a: number, b: number, px: number, py: number): Point {
  // Iteración de punto fijo sin trigonometría; converge en pocas vueltas.
  let tx = Math.SQRT1_2
  let ty = Math.SQRT1_2
  for (let k = 0; k < 6; k++) {
    const x = a * tx
    const y = b * ty
    const ex = ((a * a - b * b) * tx ** 3) / a
    const ey = ((b * b - a * a) * ty ** 3) / b
    const r = Math.hypot(x - ex, y - ey)
    const q = Math.hypot(px - ex, py - ey) || 1e-12
    tx = Math.min(1, Math.max(0, ((px - ex) * r) / q + ex) / a)
    ty = Math.min(1, Math.max(0, ((py - ey) * r) / q + ey) / b)
    const t = Math.hypot(tx, ty)
    tx /= t
    ty /= t
  }
  return { x: a * tx, y: b * ty }
}

function distanceToEllipse(p: Point, s: Extract<HoldShape, { type: 'ellipse' }>): number {
  const rad = (-s.rot * Math.PI) / 180
  const dx = p.x - s.cx
  const dy = p.y - s.cy
  // Llevar el punto al sistema de la elipse (centrada y sin giro)
  const lx = dx * Math.cos(rad) - dy * Math.sin(rad)
  const ly = dx * Math.sin(rad) + dy * Math.cos(rad)
  if ((lx / s.rx) ** 2 + (ly / s.ry) ** 2 <= 1) return 0
  const c = closestOnEllipse(s.rx, s.ry, Math.abs(lx), Math.abs(ly))
  return Math.hypot(Math.abs(lx) - c.x, Math.abs(ly) - c.y)
}

function pointInPolygon(p: Point, pts: Point[]): boolean {
  let inside = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i]!
    const b = pts[j]!
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside
    }
  }
  return inside
}

export function distanceToSegment(p: Point, a: Point, b: Point): number {
  const vx = b.x - a.x
  const vy = b.y - a.y
  const len2 = vx * vx + vy * vy
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / len2))
  return Math.hypot(p.x - (a.x + t * vx), p.y - (a.y + t * vy))
}

/** 0 si el punto está dentro de la forma; si no, la distancia a su borde. */
export function distanceToShape(p: Point, s: HoldShape): number {
  if (s.type === 'ellipse') return distanceToEllipse(p, s)
  if (pointInPolygon(p, s.points)) return 0
  let min = Infinity
  for (let i = 0, j = s.points.length - 1; i < s.points.length; j = i++) {
    min = Math.min(min, distanceToSegment(p, s.points[j]!, s.points[i]!))
  }
  return min
}

export function shapeArea(s: HoldShape): number {
  if (s.type === 'ellipse') return Math.PI * s.rx * s.ry
  let sum = 0
  for (let i = 0, j = s.points.length - 1; i < s.points.length; j = i++) {
    sum += s.points[j]!.x * s.points[i]!.y - s.points[i]!.x * s.points[j]!.y
  }
  return Math.abs(sum) / 2
}
