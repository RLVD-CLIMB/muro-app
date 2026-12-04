import { clipByCut, fadeLine, fitSimilarity, sideOf, triangulate } from './cut.ts'
import { panelToWall } from './wall.ts'

const square = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }]
// Línea vertical x = 40 hacia abajo: se ve el lado de x < 40
const cut = { a: { x: 40, y: 0 }, b: { x: 40, y: 100 } }

test('sideOf: positivo en el lado que se ve', () => {
  expect(sideOf(cut, { x: 10, y: 50 })).toBe(30)
  expect(sideOf(cut, { x: 70, y: 50 })).toBe(-30)
})

test('clipByCut deja el lado visible y el margen pedido', () => {
  const xs = (pts: { x: number }[]) => Math.max(...pts.map((p) => p.x))
  expect(xs(clipByCut(square, cut))).toBe(40)
  expect(xs(clipByCut(square, cut, 15))).toBeCloseTo(55)
  expect(clipByCut(square, cut)).toHaveLength(4)
})

test('fadeLine va de transparente (fuera) a opaco (dentro)', () => {
  const [from, to] = fadeLine({ ...cut, with: 'b', fade: 10 })
  expect(from).toEqual({ x: 50, y: 0 })
  expect(to).toEqual({ x: 30, y: 0 })
})

test('fitSimilarity recupera giro, escala y traslado, sin error', () => {
  const pl = { offsetX: 300, offsetY: -20, scale: 0.5, angle: 12 }
  const pts = [{ x: 10, y: 20 }, { x: 400, y: 80 }, { x: 150, y: 600 }]
  const fit = fitSimilarity(pts.map((p) => ({ from: p, to: panelToWall(p, pl) })))!
  expect(fit.scale).toBeCloseTo(0.5)
  expect(fit.angle).toBeCloseTo(12)
  expect(fit.offsetX).toBeCloseTo(300)
  expect(fit.offsetY).toBeCloseTo(-20)
  expect(fit.error).toBeCloseTo(0)
})

test('fitSimilarity mide el desajuste de un par mal tocado', () => {
  const pairs = [
    { from: { x: 0, y: 0 }, to: { x: 0, y: 0 } },
    { from: { x: 100, y: 0 }, to: { x: 100, y: 0 } },
    { from: { x: 0, y: 100 }, to: { x: 0, y: 130 } },
  ]
  expect(fitSimilarity(pairs)!.error).toBeGreaterThan(5)
})

test('triangulate parte un contorno con muesca sin salirse de él', () => {
  // Una «L»: área 3 × 100², en 4 triángulos
  const l = [{ x: 0, y: 0 }, { x: 200, y: 0 }, { x: 200, y: 100 }, { x: 100, y: 100 }, { x: 100, y: 200 }, { x: 0, y: 200 }]
  const tris = triangulate(l)
  const area = (t: { x: number; y: number }[]) => Math.abs(t.reduce((s, p, i) => { const q = t[(i + 1) % t.length]!; return s + p.x * q.y - q.x * p.y }, 0)) / 2
  expect(tris).toHaveLength(4)
  expect(tris.reduce((s, t) => s + area(t), 0)).toBeCloseTo(30000)
})
