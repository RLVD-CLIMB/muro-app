import type { Panel } from '../data/walls.ts'
import { applyHomography, type Point, type Quad } from '../lib/geometry/homography.ts'
import { MAX_RECTIFIED_SIDE } from '../lib/image/rectify.ts'
import { buildRectification } from './rectification.ts'
import { joinPanels, snapToSeam } from './seam.ts'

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

test('al unir, los dos puntos de la arista caen en el mismo sitio del muro', () => {
  const prev = { px_per_step: 200, offset_x: 50, offset_y: 20 } as Panel
  const previous: [Point, Point] = [{ x: 2000, y: 100 }, { x: 1800, y: 2500 }]
  const base = buildRectification(corners, 2, 2, 1932, 2576, face)
  const next: [Point, Point] = [base.outlineOut[0]!, base.outlineOut[3]!]
  const j = joinPanels(prev, previous, { corners, cols: 2, rows: 2, srcW: 1932, srcH: 2576, outline: face }, base, next)

  const k = 100 / j.pxPerStep
  for (const [i, photo] of [face[0]!, face[3]!].entries()) {
    const q = applyHomography(j.rect.h, photo)
    expect(j.offsetX + (q.x - j.rect.out.x) * k).toBeCloseTo(50 + previous[i]!.x * 0.5, 3)
    expect(j.offsetY + (q.y - j.rect.out.y) * k).toBeCloseTo(20 + previous[i]!.y * 0.5, 3)
  }
})

test('los vértices junto a la arista se pegan a ella y se meten un poco en el panel anterior', () => {
  // Arista vertical en x=0; el panel queda a la derecha
  const outline = [{ x: 3, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: -2, y: 100 }]
  const r = snapToSeam(outline, [{ x: 0, y: 0 }, { x: 0, y: 100 }], 5)
  expect(r[0]).toEqual({ x: -5, y: 0 })
  expect(r[3]).toEqual({ x: -5, y: 100 })
  expect(r[1]).toEqual({ x: 100, y: 0 })
})
