import type { Hold, Panel } from '../data/walls.ts'
import { diffHolds, insertPoint, movePoint, removePoint, moveHold, newHoldAt, panelAt, setHoldSize, DEFAULT_HOLD_RADIUS } from './holdEdits.ts'

const panel = (over: Partial<Panel>): Panel => ({
  id: 'p', version_id: 'v', position: 1, name: 'P', angle_deg: 0, image_path: 'x',
  width_px: 1000, height_px: 1000, grid_cols: 10, grid_rows: 10, px_per_step: 100,
  outline: [{ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 1000, y: 1000 }, { x: 0, y: 1000 }],
  offset_x: 0, offset_y: 0, ...over,
})
// p2: a la derecha, escala 2 (px_per_step 50), contorno triangular
const p1 = panel({ id: 'p1' })
const p2 = panel({ id: 'p2', offset_x: 1000, px_per_step: 50, width_px: 500, height_px: 500,
  outline: [{ x: 0, y: 0 }, { x: 500, y: 0 }, { x: 0, y: 500 }] })
const ellipse = (id: string, cx = 100, cy = 100): Hold => ({ id, panelId: 'p1', kind: 'hold', shape: { type: 'ellipse', cx, cy, rx: 10, ry: 10, rot: 0 } })

describe('panelAt', () => {
  test('devuelve el panel cuyo contorno contiene el punto', () => {
    expect(panelAt({ x: 500, y: 500 }, [p1, p2])?.id).toBe('p1')
    expect(panelAt({ x: 1100, y: 100 }, [p1, p2])?.id).toBe('p2')
  })
  test('fuera de todos los contornos, null', () => {
    // Dentro de la foto de p2 pero fuera de su triángulo
    expect(panelAt({ x: 1900, y: 900 }, [p1, p2])).toBeNull()
    expect(panelAt({ x: -10, y: 10 }, [p1, p2])).toBeNull()
  })
})

describe('newHoldAt', () => {
  test('crea una elipse en coordenadas de la foto del panel, de tamaño fijo en el muro', () => {
    const h = newHoldAt({ x: 1100, y: 100 }, p2)
    expect(h.panelId).toBe('p2')
    expect(h.kind).toBe('hold')
    expect(h.shape).toEqual({ type: 'ellipse', cx: 50, cy: 50, rx: DEFAULT_HOLD_RADIUS / 2, ry: DEFAULT_HOLD_RADIUS / 2, rot: 0 })
    expect(h.id).toMatch(/^[0-9a-f-]{36}$/)
  })
})

describe('moveHold y setHoldSize', () => {
  test('mover en unidades de muro según la escala del panel', () => {
    const h = moveHold(ellipse('a'), 10, -4, 2)
    expect(h.shape).toMatchObject({ cx: 105, cy: 98 })
  })
  test('mover un polígono desplaza todos sus puntos', () => {
    const poly: Hold = { id: 'b', panelId: 'p1', kind: 'hold', shape: { type: 'polygon', points: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 10 }] } }
    expect(moveHold(poly, 5, 5, 1).shape).toEqual({ type: 'polygon', points: [{ x: 5, y: 5 }, { x: 15, y: 5 }, { x: 5, y: 15 }] })
  })
  test('ancho y alto en unidades de muro (diámetro)', () => {
    const h = setHoldSize(ellipse('a'), { widthUnits: 100, heightUnits: 40, rot: 30 }, 2)
    expect(h.shape).toMatchObject({ rx: 25, ry: 10, rot: 30 })
  })
})

describe('diffHolds', () => {
  test('separa altas, cambios y bajas', () => {
    const original = [ellipse('a'), ellipse('b'), ellipse('c')]
    const current = [ellipse('a'), { ...ellipse('b'), kind: 'volume' as const }, ellipse('n')]
    expect(diffHolds(original, current)).toEqual({
      created: [ellipse('n')],
      updated: [{ ...ellipse('b'), kind: 'volume' }],
      deleted: ['c'],
    })
  })
  test('sin cambios, todo vacío', () => {
    expect(diffHolds([ellipse('a')], [ellipse('a')])).toEqual({ created: [], updated: [], deleted: [] })
  })
})

describe('editar puntos del contorno', () => {
  const square: Hold = { id: 'h', panelId: 'p', kind: 'hold', shape: { type: 'polygon', points: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }] } }
  const pts = (h: Hold) => (h.shape.type === 'polygon' ? h.shape.points : [])

  test('mover un punto pasa de unidades de muro a px del panel', () => {
    expect(pts(movePoint(square, 2, 4, -2, 2))[2]).toEqual({ x: 12, y: 9 })
    expect(pts(movePoint(square, 2, 4, -2, 2))[0]).toEqual({ x: 0, y: 0 })
  })

  test('un punto nuevo entra en el lado más cercano', () => {
    const r = insertPoint(square, { x: 12, y: 5 })!
    expect(r.index).toBe(2)
    expect(pts(r.hold)).toEqual([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 12, y: 5 }, { x: 10, y: 10 }, { x: 0, y: 10 }])
    // Lado de cierre: del último al primero
    expect(insertPoint(square, { x: -1, y: 5 })!.index).toBe(4)
  })

  test('quitar un punto, pero nunca por debajo de 3', () => {
    const three = removePoint(square, 0)
    expect(pts(three)).toHaveLength(3)
    expect(removePoint(three, 0)).toBe(three)
  })
})
