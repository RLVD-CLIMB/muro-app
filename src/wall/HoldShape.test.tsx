import { render } from '@testing-library/react'
import { HoldShapeView } from './HoldShape.tsx'

const ellipse = { type: 'ellipse' as const, cx: 50, cy: 60, rx: 10, ry: 8, rot: 15 }
const svg = (ui: React.ReactNode) => render(<svg>{ui}</svg>).container

describe('HoldShapeView', () => {
  test('pie: amarillo y discontinuo', () => {
    const c = svg(<HoldShapeView shape={ellipse} role="foot" />)
    const el = c.querySelector('[data-role="foot"] ellipse:not([data-halo])')!
    expect(el.getAttribute('stroke')).toBe('#eab308')
    expect(el.getAttribute('stroke-dasharray')).toBe('5 3')
  })

  test('top: rojo y de una sola línea, igual de fina que la mano', () => {
    const rings = svg(<HoldShapeView shape={ellipse} role="top" />).querySelectorAll('[data-role="top"] ellipse:not([data-halo])')
    expect(rings).toHaveLength(1)
    expect(rings[0]!.getAttribute('stroke')).toBe('#ef4444')
    expect(rings[0]!.getAttribute('stroke-width')).toBe('2')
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
