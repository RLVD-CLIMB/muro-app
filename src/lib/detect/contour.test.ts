import {
  acceptBoxContour, cropFor, fewerPoints, maskToPolygon, MAX_POINTS, traceBorder, type Box,
} from './contour.ts'

function mask(w: number, h: number, fill: (x: number, y: number) => boolean): Uint8Array {
  const m = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (fill(x, y)) m[y * w + x] = 1
  return m
}

describe('cropFor', () => {
  test('caja normal: recorte de rejilla, sin salirse de la imagen', () => {
    expect(cropFor({ x0: 100, y0: 100, x1: 200, y1: 200 }, 4096, 3000)).toEqual({ x: 0, y: 0, side: 1024 })
  })

  test('caja normal junto al borde: se sujeta al tamaño de la imagen', () => {
    // centro (4045, 2945): x = clamp(round(3533/700)*700) = clamp(3500) = 3072; y = clamp(2100) = 1976
    expect(cropFor({ x0: 4000, y0: 2900, x1: 4090, y1: 2990 }, 4096, 3000)).toEqual({ x: 3072, y: 1976, side: 1024 })
  })

  test('caja grande: recorte propio centrado, 1,5 veces su lado mayor', () => {
    expect(cropFor({ x0: 1000, y0: 1000, x1: 1800, y1: 1400 }, 4096, 3000)).toEqual({ x: 800, y: 600, side: 1200 })
  })
})

describe('cropFor: la caja ampliada cabe entera en el recorte', () => {
  const inside = (box: Box) => {
    const c = cropFor(box, 4096, 3000)
    const pad = 0.03 * Math.max(box.x1 - box.x0, box.y1 - box.y0)
    expect(c.x).toBeLessThanOrEqual(Math.max(0, box.x0 - pad))
    expect(c.y).toBeLessThanOrEqual(Math.max(0, box.y0 - pad))
    expect(c.x + c.side).toBeGreaterThanOrEqual(Math.min(4096, box.x1 + pad))
    expect(c.y + c.side).toBeGreaterThanOrEqual(Math.min(3000, box.y1 + pad))
    return c
  }

  test('caja de 500 px que la rejilla cortaría: recorte desplazado, sin ampliar', () => {
    expect(inside({ x0: 600, y0: 100, x1: 1100, y1: 600 })).toEqual({ x: 338, y: 0, side: 1024 })
  })

  test('cualquier caja de hasta BIG_BOX, en cualquier posición', () => {
    for (const size of [330, 450, 600]) {
      for (let x = 0; x + size <= 4096; x += 97) inside({ x0: x, y0: 1000, x1: x + size, y1: 1000 + size })
      for (let y = 0; y + size <= 3000; y += 89) inside({ x0: 1000, y0: y, x1: 1000 + size, y1: y + size })
    }
  })
})

describe('maskToPolygon', () => {
  test('cuadrado 20×20 con una mota de 3 px: área 400 y puntos dentro del cuadrado', () => {
    const m = mask(64, 64, (x, y) => (x >= 10 && x < 30 && y >= 10 && y < 30) || (x === 50 && y >= 50 && y < 53))
    const r = maskToPolygon(m, 64, 64)!
    expect(r.area).toBe(400)
    expect(r.points.length).toBeGreaterThanOrEqual(4)
    expect(r.points.length).toBeLessThanOrEqual(8)
    for (const p of r.points) {
      expect(p.x).toBeGreaterThanOrEqual(10)
      expect(p.x).toBeLessThanOrEqual(29)
      expect(p.y).toBeGreaterThanOrEqual(10)
      expect(p.y).toBeLessThanOrEqual(29)
    }
  })

  test('máscara vacía: null', () => {
    expect(maskToPolygon(new Uint8Array(64 * 64), 64, 64)).toBeNull()
  })

  test('mancha de 8 px o menos: null', () => {
    const m = mask(64, 64, (x, y) => x < 2 && y < 4)
    expect(maskToPolygon(m, 64, 64)).toBeNull()
  })

  test('círculo de radio 200: como mucho MAX_POINTS puntos', () => {
    const R = 200
    const m = mask(512, 512, (x, y) => (x - 256) ** 2 + (y - 256) ** 2 <= R * R)
    const r = maskToPolygon(m, 512, 512)!
    expect(r.points.length).toBeLessThanOrEqual(MAX_POINTS)
    expect(r.points.length).toBeGreaterThanOrEqual(4)
  })
})

describe('traceBorder', () => {
  test('dos lóbulos unidos solo por el píxel inicial: recorre los dos', () => {
    // El píxel inicial (5,0) toca en diagonal al lóbulo izquierdo y de lado al derecho
    const m = mask(10, 5, (x, y) =>
      (x === 5 && y === 0) || (x >= 6 && x <= 8 && y <= 2) || (x >= 2 && x <= 4 && y >= 1 && y <= 3))
    const blob = [...m.keys()].filter((i) => m[i])
    const ring = traceBorder(blob, 10, 5)
    expect(Math.min(...ring.map((p) => p.x))).toBe(2)
    expect(Math.max(...ring.map((p) => p.x))).toBe(8)
    expect(Math.max(...ring.map((p) => p.y))).toBe(3)
    // El inicial aparece una vez por lóbulo y no se da una segunda vuelta
    expect(ring.filter((p) => p.x === 5 && p.y === 0)).toHaveLength(2)
    expect(ring.length).toBeLessThan(20)
  })

  test('mancha normal: el punto inicial aparece una vez', () => {
    const ring = traceBorder([0, 1, 4, 5], 4, 2)
    expect(ring).toEqual([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }])
  })
})

describe('acceptBoxContour', () => {
  const box: Box = { x0: 0, y0: 0, x1: 100, y1: 100 }

  test('puntuación y área dentro de rango: aceptado', () => {
    expect(acceptBoxContour(0.9, 6000, box)).toBe(true)
  })

  test('puntuación baja: rechazado', () => {
    expect(acceptBoxContour(0.7, 6000, box)).toBe(false)
  })

  test('área por debajo de 0,3 veces la elipse: rechazado', () => {
    expect(acceptBoxContour(0.9, 2000, box)).toBe(false)
  })

  test('área por encima de 1,3 veces la elipse: rechazado', () => {
    expect(acceptBoxContour(0.9, 11000, box)).toBe(false)
  })
})

test('fewerPoints deja un círculo de 100 puntos en como mucho 12 sin deformarlo', () => {
  const ring = Array.from({ length: 100 }, (_, i) => ({ x: 50 + 40 * Math.cos(i / 16), y: 50 + 40 * Math.sin(i / 16) }))
  const out = fewerPoints(ring, 12)
  expect(out.length).toBeLessThanOrEqual(12)
  expect(out.length).toBeGreaterThanOrEqual(3)
  for (const p of out) expect(Math.hypot(p.x - 50, p.y - 50)).toBeCloseTo(40, 0)
})
