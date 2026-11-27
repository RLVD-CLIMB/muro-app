import { applyHomography, computeHomography, invertMat3, type Point, type Quad } from './homography.ts'

const close = (a: Point, b: Point, digits = 6) => {
  expect(a.x).toBeCloseTo(b.x, digits)
  expect(a.y).toBeCloseTo(b.y, digits)
}

describe('computeHomography', () => {
  test('cuadrado unidad a rectángulo 200×100 lleva el centro al centro', () => {
    const src: Quad = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }]
    const dst: Quad = [{ x: 0, y: 0 }, { x: 200, y: 0 }, { x: 200, y: 100 }, { x: 0, y: 100 }]
    const h = computeHomography(src, dst)
    close(applyHomography(h, { x: 0.5, y: 0.5 }), { x: 100, y: 50 })
  })

  test('un cuadrilátero en perspectiva lleva cada esquina a su destino', () => {
    const src: Quad = [{ x: 10, y: 20 }, { x: 300, y: 5 }, { x: 320, y: 280 }, { x: 0, y: 260 }]
    const dst: Quad = [{ x: 0, y: 0 }, { x: 600, y: 0 }, { x: 600, y: 540 }, { x: 0, y: 540 }]
    const h = computeHomography(src, dst)
    src.forEach((p, i) => close(applyHomography(h, p), dst[i]!))
  })

  test('las 4 esquinas alineadas lanzan error', () => {
    const line: Quad = [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 2 }, { x: 3, y: 3 }]
    const dst: Quad = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }]
    expect(() => computeHomography(line, dst)).toThrow()
  })
})

describe('invertMat3', () => {
  test('la inversa deshace la homografía', () => {
    const src: Quad = [{ x: 10, y: 20 }, { x: 300, y: 5 }, { x: 320, y: 280 }, { x: 0, y: 260 }]
    const dst: Quad = [{ x: 0, y: 0 }, { x: 600, y: 0 }, { x: 600, y: 540 }, { x: 0, y: 540 }]
    const h = computeHomography(src, dst)
    const inv = invertMat3(h)
    for (const p of [{ x: 50, y: 60 }, { x: 200, y: 140 }, { x: 310, y: 270 }]) {
      close(applyHomography(inv, applyHomography(h, p)), p)
    }
  })

  test('una matriz singular lanza error', () => {
    expect(() => invertMat3([1, 2, 3, 2, 4, 6, 0, 0, 1])).toThrow()
  })
})
