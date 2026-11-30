import { applyHomography, type Point, type Quad } from '../lib/geometry/homography.ts'
import { MAX_RECTIFIED_SIDE } from '../lib/image/rectify.ts'
import { boundingQuad, buildRectification, FACE_STEPS, nextPosition } from './rectification.ts'

const face: Point[] = [{ x: 100, y: 100 }, { x: 900, y: 200 }, { x: 800, y: 1300 }, { x: 150, y: 1200 }]

test('sin tocar las esquinas la foto queda tal cual, recortada a la cara', () => {
  const r = buildRectification(boundingQuad(face), face)
  expect(r.out).toEqual({ x: 100, y: 100, w: 800, h: 1200 })
  expect(r.outlineOut[1]!.x).toBeCloseTo(800, 6)
  expect(r.outlineOut[1]!.y).toBeCloseTo(100, 6)
  expect(r.pxPerStep).toBe(1200 / FACE_STEPS)
})

test('al mover una esquina, las 4 pasan a formar un rectángulo', () => {
  const quad: Quad = [{ x: 120, y: 120 }, { x: 880, y: 220 }, { x: 800, y: 1300 }, { x: 150, y: 1200 }]
  const r = buildRectification(quad, face)
  const [tl, tr, br, bl] = quad.map((p) => applyHomography(r.h, p))
  expect(tr!.y).toBeCloseTo(tl!.y, 6)
  expect(bl!.x).toBeCloseTo(tl!.x, 6)
  expect(br!.x).toBeCloseTo(tr!.x, 6)
})

test('una cara enorme se reduce sin recortarla', () => {
  const big = face.map((p) => ({ x: p.x * 8, y: p.y * 8 }))
  const r = buildRectification(boundingQuad(big), big)
  expect(Math.max(r.out.w, r.out.h)).toBeLessThanOrEqual(MAX_RECTIFIED_SIDE)
  expect(r.outlineOut).toHaveLength(4)
})

test('la posición siguiente va detrás de la mayor', () => {
  expect(nextPosition([])).toBe(1)
  expect(nextPosition([{ position: 3 }, { position: 1 }])).toBe(4)
})
