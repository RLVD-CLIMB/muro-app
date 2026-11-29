import type { Panel } from '../data/walls.ts'
import { autoLayout, nextPanelOffset, withOffsets } from './layout.ts'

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
