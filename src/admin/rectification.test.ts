import { applyHomography, type Quad } from '../lib/geometry/homography.ts'
import { buildRectification, nextPosition, scalePoints } from './rectification.ts'

// Esquinas tocadas en la foto (en px de la foto ya cargada)
const corners: Quad = [{ x: 100, y: 80 }, { x: 900, y: 120 }, { x: 950, y: 1300 }, { x: 60, y: 1250 }]

describe('buildRectification', () => {
  test('lleva las 4 esquinas a un rectángulo de cols×rows huecos a la resolución calculada', () => {
    const r = buildRectification(corners, 10, 12, 1000, 1400)
    const third = applyHomography(r.h, corners[2])
    expect(third.x).toBeCloseTo(10 * r.pxPerStep, 6)
    expect(third.y).toBeCloseTo(12 * r.pxPerStep, 6)
  })

  test('las esquinas en la foto enderezada quedan relativas al recorte', () => {
    const r = buildRectification(corners, 10, 12, 1000, 1400)
    expect(r.cornersOut[0].x).toBeCloseTo(-r.out.x, 6)
    expect(r.cornersOut[0].y).toBeCloseTo(-r.out.y, 6)
    expect(r.cornersOut[2].x).toBeCloseTo(10 * r.pxPerStep - r.out.x, 6)
  })

  test('el recorte cubre al menos las 4 esquinas tocadas', () => {
    const r = buildRectification(corners, 10, 12, 1000, 1400)
    for (const c of r.cornersOut) {
      expect(c.x).toBeGreaterThanOrEqual(-1)
      expect(c.y).toBeGreaterThanOrEqual(-1)
      expect(c.x).toBeLessThanOrEqual(r.out.w + 1)
      expect(c.y).toBeLessThanOrEqual(r.out.h + 1)
    }
  })

  test('huecos no válidos lanzan error', () => {
    expect(() => buildRectification(corners, 0, 12, 1000, 1400)).toThrow(RangeError)
  })
})

describe('scalePoints', () => {
  test('pasa puntos de la imagen mostrada a la foto cargada', () => {
    expect(scalePoints([{ x: 10, y: 20 }], 0.5)).toEqual([{ x: 5, y: 10 }])
  })
})

describe('nextPosition', () => {
  test('el siguiente panel va detrás del último', () => {
    expect(nextPosition([])).toBe(1)
    expect(nextPosition([{ position: 1 }, { position: 3 }])).toBe(4)
  })
})
