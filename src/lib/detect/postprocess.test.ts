import { boxesToShapes, decodeYolo, iou, letterbox, nms, type Box } from './postprocess.ts'

describe('letterbox', () => {
  test('escala para que el lado largo quepa y centra con relleno', () => {
    // 4000×2000 en 2560: escala 0,64 → 2560×1280, relleno vertical de 640 arriba y abajo
    expect(letterbox(4000, 2000, 2560)).toEqual({ size: 2560, scale: 0.64, padX: 0, padY: 640, drawW: 2560, drawH: 1280 })
  })
  test('una imagen vertical se rellena a los lados', () => {
    const l = letterbox(1000, 2000, 2560)
    expect(l.scale).toBeCloseTo(1.28, 6)
    expect(l.padX).toBe(640)
    expect(l.padY).toBe(0)
  })
})

describe('decodeYolo', () => {
  // Salida [1, 5, N] por filas: cx de todas, cy de todas, w, h, puntuación
  function output(boxes: [number, number, number, number, number][]) {
    const n = boxes.length
    const data = new Float32Array(5 * n)
    boxes.forEach((b, i) => b.forEach((v, k) => { data[k * n + i] = v }))
    return { data, dims: [1, 5, n] }
  }

  test('pasa las cajas a px de la imagen original y descarta las de puntuación baja', () => {
    const lb = letterbox(4000, 2000, 2560) // escala 0,64, relleno vertical 640
    const out = output([
      [1280, 1280, 64, 32, 0.9], // centro de la imagen
      [100, 700, 64, 64, 0.1], // puntuación baja
    ])
    const boxes = decodeYolo(out.data, out.dims, lb, 0.25)
    expect(boxes).toHaveLength(1)
    expect(boxes[0]!.cx).toBeCloseTo(2000, 6)
    expect(boxes[0]!.cy).toBeCloseTo(1000, 6)
    expect(boxes[0]!.w).toBeCloseTo(100, 6)
    expect(boxes[0]!.h).toBeCloseTo(50, 6)
    expect(boxes[0]!.score).toBeCloseTo(0.9, 6)
  })

  test('una salida con forma inesperada lanza error', () => {
    expect(() => decodeYolo(new Float32Array(12), [1, 6, 2], letterbox(10, 10, 640))).toThrow()
  })
})

describe('nms', () => {
  const box = (cx: number, cy: number, w: number, h: number, score: number): Box => ({ cx, cy, w, h, score })

  test('iou de dos cajas iguales es 1 y de dos separadas 0', () => {
    expect(iou(box(0, 0, 10, 10, 1), box(0, 0, 10, 10, 1))).toBeCloseTo(1, 6)
    expect(iou(box(0, 0, 10, 10, 1), box(100, 0, 10, 10, 1))).toBe(0)
  })

  test('de dos cajas muy solapadas se queda con la de más puntuación', () => {
    const r = nms([box(100, 100, 40, 40, 0.6), box(102, 101, 40, 40, 0.9), box(300, 300, 40, 40, 0.5)], 0.45)
    expect(r).toHaveLength(2)
    expect(r[0]!.score).toBe(0.9)
    expect(r.map((b) => b.cx)).toEqual([102, 300])
  })

  test('presas pegadas pero distintas se conservan', () => {
    const r = nms([box(100, 100, 40, 40, 0.8), box(130, 100, 40, 40, 0.7)], 0.45)
    expect(r).toHaveLength(2)
  })
})

describe('boxesToShapes', () => {
  const outline = [{ x: 0, y: 0 }, { x: 500, y: 0 }, { x: 500, y: 500 }, { x: 0, y: 500 }]

  test('cada caja pasa a ser una elipse inscrita', () => {
    expect(boxesToShapes([{ cx: 100, cy: 200, w: 40, h: 20, score: 0.9 }], outline)).toEqual([
      { type: 'ellipse', cx: 100, cy: 200, rx: 20, ry: 10, rot: 0 },
    ])
  })

  test('se descartan las que tienen el centro fuera del contorno', () => {
    const r = boxesToShapes([
      { cx: 100, cy: 100, w: 20, h: 20, score: 0.9 },
      { cx: 600, cy: 100, w: 20, h: 20, score: 0.9 },
    ], outline)
    expect(r).toHaveLength(1)
  })

  test('sin contorno se conservan todas', () => {
    expect(boxesToShapes([{ cx: 600, cy: 100, w: 20, h: 20, score: 0.9 }], [])).toHaveLength(1)
  })
})
