import { photoPieces, visibleHolds, visibleOutline, type Panel } from '../data/walls.ts'
import { alignPanel, autoLayout, joinCuts, nextPanelOffset, withOffsets } from './layout.ts'

const panel = (over: Partial<Panel>): Panel => ({
  id: 'p', version_id: 'v', position: 1, name: 'P', angle_deg: 0, image_path: 'x',
  width_px: 600, height_px: 720, grid_cols: 6, grid_rows: 7, px_per_step: 100,
  outline: [], offset_x: 0, offset_y: 0, ...over,
})

describe('autoLayout', () => {
  test('en fila por posición, sin hueco y alineados por abajo', () => {
    const a = panel({ id: 'a', position: 1, width_px: 600, height_px: 720 })
    const b = panel({ id: 'b', position: 2, width_px: 480, height_px: 660 })
    expect(autoLayout([b, a])).toEqual({ a: { offsetX: 0, offsetY: 0 }, b: { offsetX: 600, offsetY: 60 } })
  })

  test('usa la escala de cada panel y su contorno visible', () => {
    // a: escala 1, visible x 100..700 (600), y 0..720
    const a = panel({ id: 'a', position: 1, outline: [{ x: 100, y: 0 }, { x: 700, y: 0 }, { x: 700, y: 720 }, { x: 100, y: 720 }] })
    // b: px_per_step 50 → escala 2; visible 0..300 × 0..300 px → 600×600 unidades
    const b = panel({ id: 'b', position: 2, px_per_step: 50, width_px: 300, height_px: 300 })
    const r = autoLayout([a, b])
    // a se desplaza para que su parte visible empiece en 0
    expect(r.a).toEqual({ offsetX: -100, offsetY: 0 })
    // b empieza donde acaba lo visible de a (600) y su base coincide (720)
    expect(r.b).toEqual({ offsetX: 600, offsetY: 120 })
  })
})

describe('nextPanelOffset', () => {
  test('un panel nuevo va a la derecha de los que ya hay, alineado por abajo', () => {
    const a = panel({ id: 'a', offset_x: 0, offset_y: 0, width_px: 600, height_px: 720 })
    const nuevo = { width_px: 480, height_px: 660, px_per_step: 100, outline: [] }
    expect(nextPanelOffset([a], nuevo)).toEqual({ offsetX: 600, offsetY: 60 })
  })

  test('el primer panel va en el origen', () => {
    expect(nextPanelOffset([], { width_px: 480, height_px: 660, px_per_step: 100, outline: [] }))
      .toEqual({ offsetX: 0, offsetY: 0 })
  })
})

describe('withOffsets', () => {
  test('aplica las posiciones editadas sin tocar el resto', () => {
    const a = panel({ id: 'a' })
    const [r] = withOffsets([a], { a: { offsetX: 12, offsetY: -3 } })
    expect(r).toMatchObject({ id: 'a', offset_x: 12, offset_y: -3, width_px: 600 })
  })
})

describe('unir paneles', () => {
  const a = panel({ id: 'a', position: 1 })
  const b = panel({ id: 'b', position: 2, width_px: 480, offset_x: 400 })
  const hold = (id: string, panelId: string, cx: number) =>
    ({ id, panelId, kind: 'hold' as const, shape: { type: 'ellipse' as const, cx, cy: 100, rx: 10, ry: 10, rot: 0 } })

  test('alignPanel coloca B sobre A por los pares de presas', () => {
    const pairs = [{ a: { x: 500, y: 100 }, b: { x: 100, y: 100 } }, { a: { x: 550, y: 600 }, b: { x: 150, y: 600 } }]
    const { offset, error } = alignPanel(a, pairs)!
    expect(offset.offsetX).toBeCloseTo(400)
    expect(offset.offsetY).toBeCloseTo(0)
    expect(offset.rotation).toBeCloseTo(0)
    expect(offset.pxPerStep).toBeCloseTo(100)
    expect(error).toBeCloseTo(0)
  })

  test('alignPanel no alinea si todos los pares de B están en el mismo punto', () => {
    expect(alignPanel(a, [{ a: { x: 500, y: 100 }, b: { x: 100, y: 100 } }, { a: { x: 550, y: 600 }, b: { x: 100, y: 100 } }])).toBeNull()
  })

  test('el corte esconde de cada panel lo que queda del lado del otro y funde el de encima', () => {
    const cuts = joinCuts(a, b, { x: 500, y: 300 }, 0, 0, true)
    expect(cuts.b.soft).toBe(true)
    expect(cuts.a.soft).toBeUndefined()
    const placed = withOffsets([a, b], { a: { offsetX: 0, offsetY: 0, cuts: [cuts.a] }, b: { offsetX: 400, offsetY: 0, cuts: [cuts.b] } })
    const holds = [hold('a-izq', 'a', 100), hold('a-tapada', 'a', 550), hold('b-tapada', 'b', 50), hold('b-der', 'b', 300)]
    expect(visibleHolds(placed, holds).map((h) => h.id)).toEqual(['a-izq', 'b-der'])
    // La foto de A llega hasta el corte más el fundido (25 unidades)
    expect(Math.max(...photoPieces(placed[0]!).flat().map((p) => p.x))).toBeCloseTo(525)
    expect(Math.max(...visibleOutline(placed[0]!).map((p) => p.x))).toBeCloseTo(500)
  })

  test('mover el corte lo desplaza hacia B', () => {
    const cuts = joinCuts(a, b, { x: 500, y: 300 }, 40, 0, true)
    const placed = withOffsets([a], { a: { offsetX: 0, offsetY: 0, cuts: [cuts.a] } })
    expect(Math.max(...visibleOutline(placed[0]!).map((p) => p.x))).toBeCloseTo(540)
  })
})

test('la franja del fundido no sale de la foto del vecino', () => {
  // B solo llega hasta y = 360: por debajo, A no puede asomar más allá del corte
  const a = panel({ id: 'a', position: 1 })
  const b = panel({ id: 'b', position: 2, width_px: 480, height_px: 360, offset_x: 400 })
  const cuts = joinCuts(a, b, { x: 500, y: 100 }, 0, 0, true)
  const [, band] = photoPieces(withOffsets([a], { a: { offsetX: 0, offsetY: 0, cuts: [cuts.a] } })[0]!)
  expect(Math.max(...band!.map((p) => p.y))).toBeCloseTo(360)
})
