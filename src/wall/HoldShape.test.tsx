import { render } from '@testing-library/react'
import { HoldShapeView } from './HoldShape.tsx'

const ellipse = { type: 'ellipse' as const, cx: 50, cy: 60, rx: 10, ry: 8, rot: 15 }
const svg = (ui: React.ReactNode) => render(<svg>{ui}</svg>).container

describe('HoldShapeView', () => {
  test('pie: amarillo y discontinuo', () => {
    const c = svg(<HoldShapeView shape={ellipse} role="foot" />)
    const el = c.querySelector('[data-role="foot"] ellipse:not([data-halo])')!
    expect(el.getAttribute('stroke')).toBe('#eab308')
    expect(el.getAttribute('stroke-dasharray')).toBe('6 4')
  })

  test('top: rojo con doble contorno', () => {
    const c = svg(<HoldShapeView shape={ellipse} role="top" />)
    const rings = c.querySelectorAll('[data-role="top"] ellipse:not([data-halo])')
    expect(rings).toHaveLength(2)
    rings.forEach((r) => expect(r.getAttribute('stroke')).toBe('#ef4444'))
  })

  test('salida: verde y trazo más grueso que la mano', () => {
    const start = svg(<HoldShapeView shape={ellipse} role="start" />).querySelector('ellipse:not([data-halo])')!
    const hand = svg(<HoldShapeView shape={ellipse} role="hand" />).querySelector('ellipse:not([data-halo])')!
    expect(start.getAttribute('stroke')).toBe('#22c55e')
    expect(Number(start.getAttribute('stroke-width'))).toBeGreaterThan(Number(hand.getAttribute('stroke-width')))
  })

  test('el grosor del trazo no cambia con el zoom', () => {
    const el = svg(<HoldShapeView shape={ellipse} role="hand" />).querySelector('ellipse:not([data-halo])')!
    expect(el.getAttribute('vector-effect')).toBe('non-scaling-stroke')
  })

  test('respeta el giro de la elipse', () => {
    const el = svg(<HoldShapeView shape={ellipse} role="hand" />).querySelector('ellipse:not([data-halo])')!
    expect(el.getAttribute('transform')).toBe('rotate(15 50 60)')
  })

  test('dibuja también presas con forma de polígono', () => {
    const poly = { type: 'polygon' as const, points: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 5, y: 8 }] }
    const el = svg(<HoldShapeView shape={poly} role="hand" />).querySelector('polygon')!
    expect(el.getAttribute('points')).toBe('0,0 10,0 5,8')
  })

  test('top con polígono: doble contorno, el exterior envuelve al interior', () => {
    const square = {
      type: 'polygon' as const,
      points: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }],
    }
    const c = svg(<HoldShapeView shape={square} role="top" />)
    const rings = c.querySelectorAll('[data-role="top"] polygon:not([data-halo])')
    expect(rings).toHaveLength(2)
    rings.forEach((r) => expect(r.getAttribute('stroke')).toBe('#ef4444'))

    const toPoints = (r: Element) =>
      (r.getAttribute('points') ?? '').split(' ').map((s) => { const [x = 0, y = 0] = s.split(',').map(Number); return { x, y } })
    const [innerEl, outerEl] = Array.from(rings)
    const inner = toPoints(innerEl!)
    const outer = toPoints(outerEl!)
    expect(outer[0]).not.toEqual(inner[0])
    // Cada punto exterior queda más lejos del centroide (5, 5) que el interior correspondiente.
    const dist = (p: { x: number; y: number }) => Math.hypot(p.x - 5, p.y - 5)
    inner.forEach((p, i) => expect(dist(outer[i]!)).toBeGreaterThan(dist(p)))
  })

  test('las presas marcadas llevan un halo oscuro debajo para leerse sobre cualquier color', () => {
    const c = svg(<HoldShapeView shape={ellipse} role="hand" />)
    expect(c.querySelector('[data-halo]')).not.toBeNull()
    expect(svg(<HoldShapeView shape={ellipse} role={null} />).querySelector('[data-halo]')).toBeNull()
  })

  test('sin rol: contorno neutro (modo edición)', () => {
    const el = svg(<HoldShapeView shape={ellipse} role={null} />).querySelector('ellipse:not([data-halo])')!
    expect(el.getAttribute('stroke')).toBe('rgba(255,255,255,0.55)')
  })
})
