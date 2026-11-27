export type Point = { x: number; y: number }
export type Quad = [Point, Point, Point, Point]
/** Matriz 3×3 por filas: [h0 h1 h2; h3 h4 h5; h6 h7 h8]. */
export type Mat3 = [number, number, number, number, number, number, number, number, number]

const EPS = 1e-12

/** Resuelve A·x = b por eliminación gaussiana con pivoteo parcial. */
function solveLinear(a: number[][], b: number[]): number[] {
  const n = b.length
  const m = a.map((row, i) => [...row, b[i]!])
  for (let col = 0; col < n; col++) {
    let pivot = col
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(m[r]![col]!) > Math.abs(m[pivot]![col]!)) pivot = r
    }
    if (Math.abs(m[pivot]![col]!) < EPS) {
      throw new Error('Puntos degenerados: tres o más esquinas están alineadas')
    }
    ;[m[col], m[pivot]] = [m[pivot]!, m[col]!]
    const rowCol = m[col]!
    for (let r = 0; r < n; r++) {
      if (r === col) continue
      const row = m[r]!
      const f = row[col]! / rowCol[col]!
      for (let c = col; c <= n; c++) row[c]! -= f * rowCol[c]!
    }
  }
  return m.map((row, i) => row[n]! / row[i]!)
}

/** Homografía que lleva cada punto de `src` a su pareja en `dst`. */
export function computeHomography(src: Quad, dst: Quad): Mat3 {
  const a: number[][] = []
  const b: number[] = []
  for (let i = 0; i < 4; i++) {
    const { x, y } = src[i]!
    const { x: u, y: v } = dst[i]!
    a.push([x, y, 1, 0, 0, 0, -u * x, -u * y])
    b.push(u)
    a.push([0, 0, 0, x, y, 1, -v * x, -v * y])
    b.push(v)
  }
  const h = solveLinear(a, b)
  return [h[0]!, h[1]!, h[2]!, h[3]!, h[4]!, h[5]!, h[6]!, h[7]!, 1]
}

export function applyHomography(h: Mat3, p: Point): Point {
  const w = h[6] * p.x + h[7] * p.y + h[8]
  return {
    x: (h[0] * p.x + h[1] * p.y + h[2]) / w,
    y: (h[3] * p.x + h[4] * p.y + h[5]) / w,
  }
}

export function invertMat3(m: Mat3): Mat3 {
  const [a, b, c, d, e, f, g, h, i] = m
  const A = e * i - f * h
  const B = -(d * i - f * g)
  const C = d * h - e * g
  const det = a * A + b * B + c * C
  if (Math.abs(det) < EPS) throw new Error('Matriz no invertible')
  return [
    A / det, -(b * i - c * h) / det, (b * f - c * e) / det,
    B / det, (a * i - c * g) / det, -(a * f - c * d) / det,
    C / det, -(a * h - b * g) / det, (a * e - b * d) / det,
  ]
}
