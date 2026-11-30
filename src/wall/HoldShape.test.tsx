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

  test('top con polígono cóncavo: doble línea hecha con dos trazos sobre el mismo contorno', () => {
    // Media luna
    const crescent = {
      type: 'polygon' as const,
      points: [{ x: 0, y: 0 }, { x: 20, y: 12 }, { x: 40, y: 0 }, { x: 20, y: 30 }],
    }
    const c = svg(<HoldShapeView shape={crescent} role="top" />)
    const rings = Array.from(c.querySelectorAll('[data-role="top"] polygon:not([data-halo])'))
    expect(rings).toHaveLength(2)
    const [wide, middle] = rings as [Element, Element]
    rings.forEach((r) => {
      expect(r.getAttribute('points')).toBe('0,0 20,12 40,0 20,30')
      expect(r.getAttribute('vector-effect')).toBe('non-scaling-stroke')
      expect(r.getAttribute('fill')).toBe('none')
    })
    expect(wide.getAttribute('stroke')).toBe('#ef4444')
    expect(middle.getAttribute('stroke')).toBe('rgba(0,0,0,0.8)')
    const width = (e: Element) => Number(e.getAttribute('stroke-width'))
    expect(width(wide)).toBe(9)
    expect(width(middle)).toBe(3)
    expect(width(c.querySelector('[data-halo]')!)).toBeGreaterThan(width(wide))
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
