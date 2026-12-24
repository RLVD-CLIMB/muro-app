import { boxesToShapes, decodeYolo, iou, leastSure, letterbox, nms, splitCandidates, floatToHalf, halfToFloat, type Box } from './postprocess.ts'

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

test('leastSure: las de menor puntuación primero, sin contar las de fuera del panel', () => {
  const outline = [{ x: 0, y: 0 }, { x: 500, y: 0 }, { x: 500, y: 500 }, { x: 0, y: 500 }]
  const box = (cx: number, score: number): Box => ({ cx, cy: 100, w: 20, h: 20, score })
  const boxes = [box(100, 0.9), box(200, 0.3), box(900, 0.26), box(300, 0.5)]
  expect(leastSure(boxes, outline, 2).map((s) => s.type === 'ellipse' && s.cx)).toEqual([200, 300])
  expect(boxes[0]!.score).toBe(0.9) // no reordena la lista de entrada
})

describe('splitCandidates', () => {
  const box = (cx: number, cy: number, w: number, h: number, score: number): Box => ({ cx, cy, w, h, score })
  const split = (boxes: Box[]) => splitCandidates(boxes, 0.25, 0.1, 140, 0.15)

  // Pendiente del detector: hoy da 2 cajas aceptadas. test.fails pasa mientras siga fallando y avisa cuando se arregle
  test.fails('una presa crema de panel1 (2026-12-03) sale en dos cajas aceptadas anidadas: cuenta como una', () => {
    // Coordenadas reales de dev-demo/copia/panel1.jpg: la misma presa, una caja dentro de la otra, ambas ≥ 0,25
    const { accepted } = split([box(1364, 1805, 112, 87, 0.75), box(1379, 1847, 84, 73, 0.76)])
    expect(accepted).toHaveLength(1)
  })

  test('las seguras pasan tal cual y las dudosas grandes son candidatas', () => {
    const sure = box(50, 50, 40, 40, 0.9)
    const big = box(500, 500, 300, 570, 0.17)
    expect(split([sure, big])).toEqual({ accepted: [sure], candidates: [big] })
  })

  test('dos candidatas de la misma presa (una dentro de la otra) dan una sola: la de más puntuación', () => {
    const whole = box(283, 1907, 302, 573, 0.17)
    const topHalf = box(240, 1747, 224, 216, 0.16)
    expect(split([topHalf, whole]).candidates).toEqual([whole])
  })

  test('desde 0,15 vale cualquier tamaño: la mayoría de las que se escapan son pequeñas', () => {
    const small = box(100, 100, 40, 30, 0.15)
    expect(split([small]).candidates).toEqual([small])
  })

  test('por debajo de 0,15, solo las grandes o las largas y finas (lado menor bajo pero largo ≥300)', () => {
    const big = box(500, 500, 300, 570, 0.12)
    const longRed = box(1024, 1505, 442, 86, 0.12)
    expect(split([big]).candidates).toEqual([big])
    expect(split([longRed]).candidates).toEqual([longRed])
    expect(split([box(500, 500, 300, 40, 0.14)]).candidates).toEqual([]) // demasiado fina: una letra o una grieta
    expect(split([box(500, 500, 200, 90, 0.14)]).candidates).toEqual([]) // no llega a 300 de largo
  })

  test('por debajo de la puntuación mínima no se ofrece nada', () => {
    expect(split([box(100, 100, 300, 300, 0.05)]).candidates).toEqual([])
  })

  test('una dudosa cuyo centro cae dentro de una segura es la misma presa repetida', () => {
    const sure = box(500, 500, 400, 400, 0.8)
    expect(split([sure, box(520, 480, 200, 200, 0.2)]).candidates).toEqual([])
  })

  test('una segura dentro de una dudosa grande no la quita (un tornillo sobre una presa blanca)', () => {
    const big = box(500, 500, 300, 570, 0.17)
    expect(split([box(500, 700, 30, 30, 0.9), big]).candidates).toEqual([big])
  })
})

describe('float16', () => {
  test('valores conocidos', () => {
    expect(floatToHalf(0)).toBe(0)
    expect(floatToHalf(1)).toBe(0x3c00)
    expect(floatToHalf(0.5)).toBe(0x3800)
    expect(floatToHalf(-2)).toBe(0xc000)
    expect(floatToHalf(65504)).toBe(0x7bff)
    expect(floatToHalf(1e9)).toBe(0x7c00)
  })

  test('ida y vuelta de lo que se usa (píxeles 0..1 y coordenadas) con error pequeño', () => {
    for (const v of [0.001, 0.0123, 0.25, 0.7071, 0.999, 12.5, 640, 2559]) {
      expect(Math.abs(halfToFloat(floatToHalf(v)) - v)).toBeLessThanOrEqual(Math.abs(v) * 0.001 + 1e-4)
    }
  })
})
