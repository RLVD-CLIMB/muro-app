import type { Mat3 } from '../geometry/homography.ts'
import { rectifiedBounds, rectifyPixels, type Pixels } from './rectify.ts'

const IDENTITY: Mat3 = [1, 0, 0, 0, 1, 0, 0, 0, 1]

/** Imagen sintética w×h donde cada píxel tiene un color distinto. */
function synthetic(w: number, h: number): Pixels {
  const data = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      data[i] = x * 60
      data[i + 1] = y * 60
      data[i + 2] = 200
      data[i + 3] = 255
    }
  }
  return { width: w, height: h, data }
}

const pixel = (img: Pixels, x: number, y: number) =>
  Array.from(img.data.slice((y * img.width + x) * 4, (y * img.width + x) * 4 + 4))

describe('rectifyPixels', () => {
  test('con la identidad devuelve los mismos píxeles', () => {
    const src = synthetic(4, 4)
    const out = rectifyPixels(src, IDENTITY, { x: 0, y: 0, w: 4, h: 4 })
    expect(out.width).toBe(4)
    expect(out.height).toBe(4)
    expect(Array.from(out.data)).toEqual(Array.from(src.data))
  })

  test('al ampliar ×2 la esquina conserva su color', () => {
    const src = synthetic(4, 4)
    const out = rectifyPixels(src, [2, 0, 0, 0, 2, 0, 0, 0, 1], { x: 0, y: 0, w: 8, h: 8 })
    expect(pixel(out, 0, 0)).toEqual(pixel(src, 0, 0))
    expect(pixel(out, 7, 7)).toEqual(pixel(src, 3, 3))
  })

  test('lo que cae fuera de la foto queda transparente', () => {
    const src = synthetic(4, 4)
    const out = rectifyPixels(src, IDENTITY, { x: -2, y: 0, w: 6, h: 4 })
    expect(pixel(out, 0, 0)[3]).toBe(0)
    expect(pixel(out, 2, 0)).toEqual(pixel(src, 0, 0))
  })
})

describe('rectifiedBounds', () => {
  test('con la identidad cubre la foto entera', () => {
    expect(rectifiedBounds(IDENTITY, 100, 50)).toEqual({ x: 0, y: 0, w: 100, h: 50 })
  })

  test('sigue a un desplazamiento', () => {
    expect(rectifiedBounds([1, 0, -20, 0, 1, 10, 0, 0, 1], 100, 50)).toEqual({ x: -20, y: 10, w: 100, h: 50 })
  })

  test('un lado demasiado grande se recorta alrededor de la zona de interés', () => {
    const focus = { x: 0, y: 0, w: 600, h: 720 }
    const r = rectifiedBounds([100, 0, 0, 0, 100, 0, 0, 0, 1], 100, 50, focus, 4096)
    expect(r.w).toBe(4096)
    expect(r.x).toBe(300 - 2048) // centrado en la zona de interés
    expect(r.h).toBe(4096)
    expect(r.y).toBe(360 - 2048)
  })

  test('si la foto llega al horizonte devuelve un recorte finito', () => {
    // Con esta homografía la esquina inferior de la foto se va al infinito
    const r = rectifiedBounds([1, 0, 0, 0, 1, 0, 0, -0.02, 1], 100, 50, { x: 0, y: 0, w: 60, h: 60 }, 4096)
    for (const v of [r.x, r.y, r.w, r.h]) expect(Number.isFinite(v)).toBe(true)
    expect(r.w).toBeLessThanOrEqual(4096)
    expect(r.h).toBeLessThanOrEqual(4096)
  })
})
