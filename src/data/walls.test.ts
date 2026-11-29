import { panelPlacement, toHold, wallBounds, type Panel } from './walls.ts'

const panel = (over: Partial<Panel> = {}): Panel => ({
  id: 'p1', version_id: 'v1', position: 1, name: 'Frontal', angle_deg: 30, image_path: 'v1/p1.jpg',
  width_px: 1000, height_px: 1200, grid_cols: 10, grid_rows: 12, px_per_step: 100,
  outline: [], offset_x: 0, offset_y: 0, ...over,
})

describe('panelPlacement', () => {
  test('convierte px de la foto a la unidad común del muro (100 por hueco)', () => {
    expect(panelPlacement(panel({ px_per_step: 50, offset_x: 300, offset_y: 20 }))).toEqual({
      offsetX: 300, offsetY: 20, scale: 2,
    })
  })
})

describe('wallBounds', () => {
  test('envuelve todos los paneles en unidades de muro', () => {
    const a = panel({ id: 'a', width_px: 1000, height_px: 1200, px_per_step: 100 }) // 1000×1200
    const b = panel({ id: 'b', width_px: 400, height_px: 600, px_per_step: 50, offset_x: 1000, offset_y: 100 }) // 800×1200
    expect(wallBounds([a, b])).toEqual({ x: 0, y: 0, w: 1800, h: 1300 })
  })

  test('si el panel tiene contorno, encuadra solo el contorno (lo de fuera no se ve)', () => {
    const outline = [{ x: 200, y: 100 }, { x: 700, y: 120 }, { x: 680, y: 900 }, { x: 220, y: 880 }]
    const a = panel({ id: 'a', width_px: 1000, height_px: 1200, px_per_step: 50, offset_x: 10, outline })
    // Escala 2: x 200..700 → 400..1400 (+10), y 100..900 → 200..1800
    expect(wallBounds([a])).toEqual({ x: 410, y: 200, w: 1000, h: 1600 })
  })

  test('sin paneles da un rectángulo mínimo', () => {
    expect(wallBounds([])).toEqual({ x: 0, y: 0, w: 1, h: 1 })
  })
})

describe('toHold', () => {
  test('adapta la fila de la base al formato de la app', () => {
    const shape = { type: 'ellipse', cx: 1, cy: 2, rx: 3, ry: 4, rot: 0 }
    expect(toHold({ id: 'h1', panel_id: 'p1', kind: 'volume', shape })).toEqual({
      id: 'h1', panelId: 'p1', kind: 'volume', shape,
    })
  })
})
