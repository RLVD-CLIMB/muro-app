import { proposeSeam, resolvePanels } from '../data/joint.ts'
import type { Panel } from '../data/walls.ts'
import { panelPlacement } from '../data/walls.ts'
import type { Point, Quad } from '../lib/geometry/homography.ts'
import { panelToWall, wallToPanel } from '../lib/geometry/wall.ts'
import { MAX_RECTIFIED_SIDE } from '../lib/image/rectify.ts'
import { buildRectification } from './rectification.ts'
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

test('una cara unida cae exactamente sobre la arista de la anterior sin girarse', () => {
  const first = { id: 'a', position: 1, px_per_step: 200, offset_x: 50, offset_y: 20 } as Panel
  const joint = { prev: [{ x: 2000, y: 100 }, { x: 1800, y: 2500 }], next: [{ x: 90, y: 40 }, { x: 120, y: 1900 }] }
  const second = { id: 'b', position: 2, px_per_step: 100, offset_x: 0, offset_y: 0, joint } as unknown as Panel
  const [a, b] = resolvePanels([second, first])
  for (const i of [0, 1] as const) {
    const A = panelToWall(joint.prev[i]!, panelPlacement(a!))
    const B = panelToWall(joint.next[i]!, panelPlacement(b!))
    expect(B.x).toBeCloseTo(A.x, 6)
    expect(B.y).toBeCloseTo(A.y, 6)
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
