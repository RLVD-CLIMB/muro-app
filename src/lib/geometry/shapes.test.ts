import { distanceToShape, shapeArea, type HoldShape } from './shapes.ts'

const ellipse = (cx: number, cy: number, rx: number, ry: number, rot = 0): HoldShape => ({
  type: 'ellipse', cx, cy, rx, ry, rot,
})

describe('distanceToShape con elipse', () => {
  test('un punto dentro da 0', () => {
    expect(distanceToShape({ x: 3, y: 1 }, ellipse(0, 0, 10, 5))).toBe(0)
  })

  test('fuera, en el eje mayor, da la distancia al borde', () => {
    expect(distanceToShape({ x: 15, y: 0 }, ellipse(0, 0, 10, 5))).toBeCloseTo(5, 4)
  })

  test('fuera, en el eje menor, da la distancia al borde', () => {
    expect(distanceToShape({ x: 0, y: -8 }, ellipse(0, 0, 10, 5))).toBeCloseTo(3, 4)
  })

  test('respeta el centro y el giro', () => {
    // Elipse girada 90°: el eje mayor pasa a ser vertical
    const s = ellipse(100, 50, 10, 5, 90)
    expect(distanceToShape({ x: 100, y: 65 }, s)).toBeCloseTo(5, 4)
    expect(distanceToShape({ x: 108, y: 50 }, s)).toBeCloseTo(3, 4)
  })

  test('un círculo da la distancia exacta en diagonal', () => {
    expect(distanceToShape({ x: 6, y: 8 }, ellipse(0, 0, 5, 5))).toBeCloseTo(5, 4)
  })
})

describe('distanceToShape con polígono', () => {
  const square: HoldShape = {
    type: 'polygon',
    points: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }],
  }

  test('un punto dentro da 0', () => {
    expect(distanceToShape({ x: 5, y: 5 }, square)).toBe(0)
  })

  test('fuera da la distancia al lado o vértice más cercano', () => {
    expect(distanceToShape({ x: 13, y: 5 }, square)).toBeCloseTo(3, 6)
    expect(distanceToShape({ x: 13, y: 14 }, square)).toBeCloseTo(5, 6)
  })
})

describe('shapeArea', () => {
  test('elipse y polígono', () => {
    expect(shapeArea(ellipse(0, 0, 10, 5))).toBeCloseTo(Math.PI * 50, 6)
    expect(shapeArea({
      type: 'polygon',
      points: [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 3 }],
    })).toBeCloseTo(6, 6)
  })
})
