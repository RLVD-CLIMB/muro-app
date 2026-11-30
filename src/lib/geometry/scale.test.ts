import type { Quad } from './homography.ts'
import { pxPerStep, WALL_UNITS_PER_STEP } from './scale.ts'

describe('pxPerStep', () => {
  test('un rectángulo de 600×720 con 10×12 huecos da 60 px por hueco', () => {
    const q: Quad = [{ x: 0, y: 0 }, { x: 600, y: 0 }, { x: 600, y: 720 }, { x: 0, y: 720 }]
    expect(pxPerStep(q, 10, 12)).toBeCloseTo(60, 6)
  })

  test('en perspectiva conserva la dirección con más detalle', () => {
    // Arriba 400 px, abajo 600 px (media 500 → 50/hueco); lados 720 px (→ 60/hueco)
    const q: Quad = [{ x: 100, y: 0 }, { x: 500, y: 0 }, { x: 600, y: 720 }, { x: 0, y: 720 }]
    expect(pxPerStep(q, 10, 12)).toBeCloseTo(Math.hypot(100, 720) / 12, 6)
  })

  test('se limita para que la foto enderezada no pase del máximo', () => {
    const q: Quad = [{ x: 0, y: 0 }, { x: 10000, y: 0 }, { x: 10000, y: 100 }, { x: 0, y: 100 }]
    expect(pxPerStep(q, 100, 1, 4096)).toBeCloseTo(40.96, 6)
  })

  test('huecos no válidos lanzan error', () => {
    const q: Quad = [{ x: 0, y: 0 }, { x: 600, y: 0 }, { x: 600, y: 720 }, { x: 0, y: 720 }]
    expect(() => pxPerStep(q, 0, 12)).toThrow(RangeError)
    expect(() => pxPerStep(q, 10, Infinity)).toThrow(RangeError)
    // La medida sale de la foto: no tiene por qué ser entera
    expect(pxPerStep(q, 6, 7.5)).toBeCloseTo(100, 6)
  })

  test('la unidad común del muro es 100 por hueco', () => {
    expect(WALL_UNITS_PER_STEP).toBe(100)
  })
})
