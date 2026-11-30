import { proposeSeam, resolvePanels } from '../data/joint.ts'
import type { Panel } from '../data/walls.ts'
import { panelPlacement } from '../data/walls.ts'
import type { Point, Quad } from '../lib/geometry/homography.ts'
import { panelToWall, wallToPanel } from '../lib/geometry/wall.ts'
import { MAX_RECTIFIED_SIDE } from '../lib/image/rectify.ts'
import { buildRectification, gridFromHoles } from './rectification.ts'
import { snapToSeam } from './seam.ts'

const corners: Quad = [{ x: 400, y: 600 }, { x: 600, y: 610 }, { x: 590, y: 800 }, { x: 405, y: 790 }]
const face: Point[] = [{ x: 100, y: 100 }, { x: 1800, y: 200 }, { x: 1700, y: 2400 }, { x: 150, y: 2300 }]

test('con un rectángulo de referencia pequeño se guarda la cara entera, sin recortarla', () => {
  const r = buildRectification(corners, 2, 2, 1932, 2576, face)
  expect(Math.max(r.out.w, r.out.h)).toBeLessThanOrEqual(MAX_RECTIFIED_SIDE)
  for (const p of r.outlineOut) {
    expect(p.x).toBeGreaterThanOrEqual(-1e-6)
    expect(p.y).toBeGreaterThanOrEqual(-1e-6)
    expect(p.x).toBeLessThanOrEqual(r.out.w + 1e-6)
    expect(p.y).toBeLessThanOrEqual(r.out.h + 1e-6)
  }
  // El rectángulo sigue midiendo 2 huecos a la resolución que se indica
  const side = Math.hypot(r.cornersOut[1].x - r.cornersOut[0].x, r.cornersOut[1].y - r.cornersOut[0].y)
  expect(side).toBeCloseTo(2 * r.pxPerStep, 4)
})

test('los puntos a la misma altura quedan a la misma altura y las aristas coinciden', () => {
  const outlineA = [{ x: 0, y: 0 }, { x: 2000, y: 0 }, { x: 1800, y: 3000 }, { x: 0, y: 3000 }]
  const outlineB = [{ x: 100, y: 0 }, { x: 900, y: 0 }, { x: 900, y: 1500 }, { x: 160, y: 1500 }]
  const first = { id: 'a', position: 1, px_per_step: 200, offset_x: 50, offset_y: 20, outline: outlineA } as unknown as Panel
  // Dos presas distintas, ni siquiera en la arista, que en la pared están a la par
  const joint = { prev: [{ x: 1500, y: 700 }, { x: 1600, y: 2400 }], next: [{ x: 400, y: 300 }, { x: 500, y: 1200 }] }
  const second = { id: 'b', position: 2, px_per_step: 100, offset_x: 0, offset_y: 0, joint, outline: outlineB } as unknown as Panel
  const [a, b] = resolvePanels([second, first])
  for (const i of [0, 1] as const) {
    const A = panelToWall(joint.prev[i]!, panelPlacement(a!))
    expect(panelToWall(joint.next[i]!, panelPlacement(b!)).y).toBeCloseTo(A.y, 6)
  }
  // La arista izquierda de la nueva cae sobre la derecha de la anterior (recta de A en el muro)
  const edge = [outlineA[1]!, outlineA[2]!].map((p) => panelToWall(p, panelPlacement(a!)))
  const xAt = (y: number) => edge[0]!.x + ((y - edge[0]!.y) * (edge[1]!.x - edge[0]!.x)) / (edge[1]!.y - edge[0]!.y)
  for (const p of [outlineB[0]!, outlineB[3]!]) {
    const q = panelToWall(p, panelPlacement(b!))
    expect(q.x).toBeCloseTo(xAt(q.y), 6)
  }
  const pl = panelPlacement(b!)
  // Una línea horizontal de la foto sigue horizontal, y la transformación se puede deshacer
  expect(panelToWall({ x: 500, y: 300 }, pl).y).toBeCloseTo(panelToWall({ x: 0, y: 300 }, pl).y, 6)
  const back = wallToPanel(panelToWall({ x: 321, y: 654 }, pl), pl)
  expect(back.x).toBeCloseTo(321, 6)
  expect(back.y).toBeCloseTo(654, 6)
})

test('propone el borde derecho de la cara anterior y el izquierdo de la nueva', () => {
  const square = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 20 }, { x: 0, y: 20 }]
  expect(proposeSeam(square, square)).toEqual({
    prev: [{ x: 10, y: 0 }, { x: 10, y: 20 }],
    next: [{ x: 0, y: 0 }, { x: 0, y: 20 }],
  })
})

test('los vértices junto a la arista se pegan a ella y se meten un poco en el panel anterior', () => {
  // Arista vertical en x=0; el panel queda a la derecha
  const outline = [{ x: 3, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: -2, y: 100 }]
  const r = snapToSeam(outline, [{ x: 0, y: 0 }, { x: 0, y: 100 }], 5)
  expect(r[0]).toEqual({ x: -5, y: 0 })
  expect(r[3]).toEqual({ x: -5, y: 100 })
  expect(r[1]).toEqual({ x: 100, y: 0 })
})

test('el ajuste a la arista es solo para dibujar: al separar, vuelve el contorno guardado', () => {
  const outline = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 92, y: 50 }, { x: 100, y: 100 }, { x: 0, y: 100 }]
  const a = { id: 'a', position: 1, px_per_step: 100, offset_x: 0, offset_y: 0, outline } as unknown as Panel
  const joint = { prev: [{ x: 100, y: 0 }, { x: 100, y: 100 }], next: [{ x: 0, y: 0 }, { x: 0, y: 100 }] }
  const b = { id: 'b', position: 2, px_per_step: 100, offset_x: 0, offset_y: 0, outline, joint } as unknown as Panel
  const joined = resolvePanels([a, b])
  expect((joined[0]!.outline as unknown as Point[])[2]).toEqual({ x: 100, y: 50 })
  const separated = resolvePanels([joined[0]!, { ...joined[1]!, joint: null }])
  expect(separated[0]!.outline).toEqual(outline)
  expect(separated[1]!.outline).toEqual(outline)
})

test('con una sola pareja no cambia la escala: solo se ajusta la altura', () => {
  const square = [{ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 1000, y: 2000 }, { x: 0, y: 2000 }]
  const a = { id: 'a', position: 1, px_per_step: 100, offset_x: 0, offset_y: 0, outline: square } as unknown as Panel
  const joint = { prev: [{ x: 900, y: 1500 }], next: [{ x: 100, y: 1200 }] }
  const b = { id: 'b', position: 2, px_per_step: 100, offset_x: 0, offset_y: 0, outline: square, joint } as unknown as Panel
  const [, joined] = resolvePanels([a, b])
  expect(joined!.matrix).toEqual([1, 0, 0, 1])
  expect(joined!.offset_y).toBeCloseTo(300, 6)
  expect(joined!.offset_x).toBeCloseTo(1000, 6)
})

test('tres agujeros dan la medida real del rectángulo de los insertos', () => {
  const rect: Quad = [{ x: 0, y: 0 }, { x: 800, y: 0 }, { x: 800, y: 2000 }, { x: 0, y: 2000 }]
  // Rejilla de 100 px: el rectángulo mide 8 × 20 huecos
  expect(gridFromHoles(rect, [{ x: 100, y: 100 }, { x: 600, y: 100 }, { x: 100, y: 600 }])).toEqual({ cols: 8, rows: 20 })
  expect(gridFromHoles(rect, [{ x: 600, y: 100 }, { x: 100, y: 100 }, { x: 100, y: 600 }])).toBeNull()
})
