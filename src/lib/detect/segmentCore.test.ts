import { describe, expect, test, vi } from 'vitest'
import { distanceToShape, shapeArea, type HoldShape } from '../geometry/shapes.ts'
import { TILE_SIZE } from './contour.ts'
import { rememberCrops, segmentPoint, segmentShapes, type Decode, type Prompt } from './segmentCore.ts'

const SIZE = { width: 3000, height: 3000 }

const ellipse = (cx: number, cy: number, r = 40): HoldShape => ({
  type: 'ellipse', cx, cy, rx: r, ry: r, rot: 0,
})

/** Máscara TILE_SIZE² con un rectángulo [x0, x1) × [y0, y1) */
function rect(x0: number, y0: number, x1: number, y1: number): Uint8Array {
  const mask = new Uint8Array(TILE_SIZE * TILE_SIZE)
  for (let y = y0; y < y1; y++) mask.fill(1, y * TILE_SIZE + x0, y * TILE_SIZE + x1)
  return mask
}

/** Decodificador falso: la elipse inscrita en la caja pedida */
const boxDecode = (score = 0.9) =>
  vi.fn(async (_embedding: unknown, prompt: Prompt) => {
    const mask = new Uint8Array(TILE_SIZE * TILE_SIZE)
    if ('box' in prompt) {
      const { x0, y0, x1, y1 } = prompt.box
      const cx = (x0 + x1) / 2
      const cy = (y0 + y1) / 2
      for (let y = Math.floor(y0); y <= y1; y++) {
        for (let x = Math.floor(x0); x <= x1; x++) {
          const d = ((x - cx) / ((x1 - x0) / 2)) ** 2 + ((y - cy) / ((y1 - y0) / 2)) ** 2
          if (d <= 1) mask[y * TILE_SIZE + x] = 1
        }
      }
    }
    return { mask, score }
  })

const fakeEncode = () => vi.fn(async () => 'embedding')

const centreOf = (s: HoldShape) => {
  if (s.type !== 'polygon') throw new Error('no es un polígono')
  const xs = s.points.map((p) => p.x)
  const ys = s.points.map((p) => p.y)
  return {
    x: (Math.min(...xs) + Math.max(...xs)) / 2,
    y: (Math.min(...ys) + Math.max(...ys)) / 2,
  }
}

describe('segmentShapes', () => {
  test('dos cajas del mismo recorte: se codifica una vez y salen polígonos en px de la imagen', async () => {
    const encode = fakeEncode()
    const onProgress = vi.fn()
    const out = await segmentShapes(
      [ellipse(200, 200), ellipse(500, 400)], SIZE, encode, boxDecode(), onProgress,
    )
    expect(encode).toHaveBeenCalledTimes(1)
    expect(out.map((s) => s.type)).toEqual(['polygon', 'polygon'])
    expect(centreOf(out[0]!).x).toBeCloseTo(200, -1)
    expect(centreOf(out[0]!).y).toBeCloseTo(200, -1)
    expect(centreOf(out[1]!).x).toBeCloseTo(500, -1)
    expect(centreOf(out[1]!).y).toBeCloseTo(400, -1)
    expect(onProgress.mock.calls).toEqual([[1, 1]])
  })

  test('recortes distintos: se conserva el orden y el progreso cuenta recortes', async () => {
    const encode = fakeEncode()
    const onProgress = vi.fn()
    const input = [ellipse(200, 200), ellipse(2500, 2500), ellipse(300, 300)]
    const out = await segmentShapes(input, SIZE, encode, boxDecode(), onProgress)
    expect(encode).toHaveBeenCalledTimes(2)
    expect(onProgress.mock.calls).toEqual([[1, 2], [2, 2]])
    expect(out).toHaveLength(3)
    expect(centreOf(out[1]!).x).toBeCloseTo(2500, -1)
    expect(centreOf(out[2]!).x).toBeCloseTo(300, -1)
  })

  test('una caja grande (recorte reducido) devuelve el contorno a su escala', async () => {
    const out = await segmentShapes([ellipse(1500, 1500, 500)], SIZE, fakeEncode(), boxDecode())
    expect(centreOf(out[0]!).x).toBeCloseTo(1500, -1)
    expect(shapeArea(out[0]!) / (Math.PI * 500 * 500)).toBeCloseTo(1.1, 1)
  })

  test('una caja de 500 px a caballo de la rejilla sale entera', async () => {
    // x de 600 a 1100: no cabe en el recorte 0..1024
    const out = await segmentShapes([ellipse(850, 400, 250)], { width: 4096, height: 3000 }, fakeEncode(), boxDecode())
    const shape = out[0]!
    if (shape.type !== 'polygon') throw new Error('no es un polígono')
    expect(Math.max(...shape.points.map((p) => p.x))).toBeGreaterThan(1095)
  })

  test('la máscara se limita a la caja más un 8 % de margen', async () => {
    // Máscara = la elipse de la caja más una cola larga hacia la derecha
    const base = boxDecode()
    const decode: Decode = async (embedding, prompt) => {
      const result = await base(embedding, prompt)
      result.mask.fill(1, 200 * TILE_SIZE + 200, 200 * TILE_SIZE + TILE_SIZE)
      return result
    }
    const out = await segmentShapes([ellipse(200, 200)], SIZE, fakeEncode(), decode)
    const shape = out[0]!
    if (shape.type !== 'polygon') throw new Error('no es un polígono')
    // caja ampliada: 160 + 80 + 4.8; margen: 8 % de 84.8
    expect(Math.max(...shape.points.map((p) => p.x))).toBeLessThanOrEqual(250)
  })

  test('con puntuación baja la presa conserva su elipse', async () => {
    const input = ellipse(200, 200)
    const out = await segmentShapes([input], SIZE, fakeEncode(), boxDecode(0.5))
    expect(out).toEqual([input])
  })

  test('un polígono de entrada sale idéntico y no se decodifica', async () => {
    const polygon: HoldShape = {
      type: 'polygon', points: [{ x: 1, y: 1 }, { x: 9, y: 1 }, { x: 5, y: 9 }],
    }
    const encode = fakeEncode()
    const decode = boxDecode()
    const out = await segmentShapes([polygon], SIZE, encode, decode)
    expect(out[0]).toBe(polygon)
    expect(encode).not.toHaveBeenCalled()
    expect(decode).not.toHaveBeenCalled()
  })
})

describe('segmentPoint', () => {
  // Le toca la zona de la rejilla que empieza en (700, 700): dentro de ella está en (300, 500)
  const point = { x: 1000, y: 1200 }
  const zone = { x: 700, y: 700, side: TILE_SIZE }
  const fixed = (mask: Uint8Array, score = 0.9): Decode => async () => ({ mask, score })

  test('devuelve el contorno en px de la imagen, con la misma zona que usan las sugerencias', async () => {
    const encode = fakeEncode()
    const decode = vi.fn(fixed(rect(200, 400, 400, 600)))
    const shape = await segmentPoint(point, SIZE, encode, decode)
    expect(encode.mock.calls).toEqual([[zone]])
    expect(decode.mock.calls[0]).toEqual(['embedding', { point: { x: 300, y: 500 } }])
    expect(shape && distanceToShape(point, shape)).toBe(0)
    expect(centreOf(shape!).x).toBeCloseTo(1000, -1)
    expect(centreOf(shape!).y).toBeCloseTo(1200, -1)
  })

  test('si la máscara no contiene el punto devuelve null', async () => {
    const shape = await segmentPoint(point, SIZE, fakeEncode(), fixed(rect(100, 100, 200, 200)))
    expect(shape).toBeNull()
  })

  test('con puntuación baja devuelve null', async () => {
    const decode = fixed(rect(200, 400, 400, 600), 0.74)
    expect(await segmentPoint(point, SIZE, fakeEncode(), decode)).toBeNull()
  })

  test('una mancha de más de la mitad del recorte se rechaza', async () => {
    const decode = fixed(rect(10, 10, 1014, 600))
    expect(await segmentPoint(point, SIZE, fakeEncode(), decode)).toBeNull()
  })

  test('una máscara vacía devuelve null', async () => {
    const decode = fixed(new Uint8Array(TILE_SIZE * TILE_SIZE))
    expect(await segmentPoint(point, SIZE, fakeEncode(), decode)).toBeNull()
  })

  test('una mancha de menos de 400 px² de la foto es ruido (un tornillo)', async () => {
    const decode = fixed(rect(290, 490, 309, 509))
    expect(await segmentPoint(point, SIZE, fakeEncode(), decode)).toBeNull()
  })

  test('una presa pequeña por encima de 400 px² se acepta', async () => {
    const decode = fixed(rect(289, 489, 311, 511))
    expect((await segmentPoint(point, SIZE, fakeEncode(), decode))?.type).toBe('polygon')
  })

  test('si toca el borde hace un segundo intento con un recorte de 1400', async () => {
    const encode = fakeEncode()
    const decode = vi.fn<Decode>()
      .mockResolvedValueOnce({ mask: rect(0, 400, 400, 600), score: 0.9 })
      .mockResolvedValueOnce({ mask: rect(412, 412, 612, 612), score: 0.9 })
    const shape = await segmentPoint(point, SIZE, encode, decode)
    expect(encode.mock.calls).toEqual([
      [zone],
      [{ x: 300, y: 500, side: 1400 }],
    ])
    expect(shape?.type).toBe('polygon')
    expect(centreOf(shape!).x).toBeCloseTo(1000, -1)
  })

  test('dos toques vecinos caen en la misma zona, aunque estén cerca de su borde', async () => {
    const encode = fakeEncode()
    const decode = fixed(rect(200, 400, 400, 600))
    for (const p of [{ x: 870, y: 870 }, { x: 1555, y: 1555 }]) await segmentPoint(p, SIZE, encode, decode)
    expect(encode.mock.calls).toEqual([[zone], [zone]])
  })

  test('no hay un tercer intento', async () => {
    const encode = fakeEncode()
    await segmentPoint(point, SIZE, encode, fixed(rect(0, 400, 400, 600)))
    expect(encode).toHaveBeenCalledTimes(2)
  })
})

describe('rememberCrops', () => {
  const crop = (x: number) => ({ x, y: 0, side: TILE_SIZE })

  test('otra petición sobre la misma zona de la misma foto no la vuelve a codificar', async () => {
    const remember = rememberCrops(2)
    const encode = fakeEncode()
    await segmentShapes([ellipse(200, 200)], SIZE, remember(1, encode), boxDecode())
    const [out] = await segmentShapes([ellipse(500, 400)], SIZE, remember(1, encode), boxDecode())
    expect(encode).toHaveBeenCalledTimes(1)
    expect(centreOf(out!).x).toBeCloseTo(500, -1)
  })

  test('la misma zona de otra foto sí se codifica', async () => {
    const remember = rememberCrops(2)
    const encode = vi.fn(async () => ({}))
    const a = await remember(1, encode)(crop(0))
    const b = await remember(2, encode)(crop(0))
    expect(encode).toHaveBeenCalledTimes(2)
    expect(a).not.toBe(b)
  })

  test('guarda solo las últimas usadas', async () => {
    const encode = vi.fn(async () => ({}))
    const remembered = rememberCrops(2)(1, encode)
    await remembered(crop(0))
    await remembered(crop(700))
    await remembered(crop(0)) // vuelve a ser la más reciente
    await remembered(crop(1400)) // echa a la de 700
    await remembered(crop(0))
    expect(encode).toHaveBeenCalledTimes(3)
    await remembered(crop(700))
    expect(encode).toHaveBeenCalledTimes(4)
  })

  test('si la codificación falla, no se guarda', async () => {
    const encode = vi.fn(async () => 'embedding')
    encode.mockRejectedValueOnce(new Error('sin memoria'))
    const remembered = rememberCrops(2)(1, encode)
    await expect(remembered(crop(0))).rejects.toThrow('sin memoria')
    expect(await remembered(crop(0))).toBe('embedding')
  })
})
