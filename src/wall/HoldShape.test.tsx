import { render } from '@testing-library/react'
import { HoldShapeView } from './HoldShape.tsx'

const ellipse = { type: 'ellipse' as const, cx: 50, cy: 60, rx: 10, ry: 8, rot: 15 }
const LINE = '[mask] ellipse:not([data-halo])' // el trazo visible; la elipse de la máscara no cuenta
const svg = (ui: React.ReactNode) => render(<svg>{ui}</svg>).container

describe('HoldShapeView', () => {
  test('pie: amarillo y discontinuo', () => {
    const c = svg(<HoldShapeView shape={ellipse} role="foot" />)
    const el = c.querySelector('[data-role="foot"] [mask] ellipse:not([data-halo])')!
    expect(el.getAttribute('stroke')).toBe('#eab308')
    expect(el.getAttribute('stroke-dasharray')).toBe('2.4 2')
  })

  test('top: rojo y de una sola línea, igual de fina que la mano (el trazo va por fuera: se dibuja doble y la máscara oculta la mitad de dentro)', () => {
    const rings = svg(<HoldShapeView shape={ellipse} role="top" />).querySelectorAll('[data-role="top"] [mask] ellipse:not([data-halo])')
    expect(rings).toHaveLength(1)
    expect(rings[0]!.getAttribute('stroke')).toBe('#ef4444')
    expect(rings[0]!.getAttribute('stroke-width')).toBe('3')
  })

  test('el grosor del trazo no cambia con el zoom', () => {
    const el = svg(<HoldShapeView shape={ellipse} role="hand" />).querySelector(LINE)!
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

test('thin: el trazo mide la mitad', () => {
  const el = svg(<HoldShapeView shape={ellipse} role="hand" thin />).querySelector('[data-role="hand"] [mask] ellipse:not([data-halo])')!
  expect(el.getAttribute('stroke-width')).toBe('1.5')
})

describe('letras de salida y top', () => {
  const ell = { type: 'ellipse' as const, cx: 100, cy: 200, rx: 20, ry: 10, rot: 0 }
  const poly = { type: 'polygon' as const, points: [{ x: 10, y: 50 }, { x: 30, y: 30 }, { x: 50, y: 50 }] }
  const badge = (shape: typeof ell | typeof poly, role: 'start' | 'hand' | 'foot' | 'top' | null, size?: number) =>
    svg(<HoldShapeView shape={shape} role={role} badge={size} />)

  test('salida y top llevan una letra encima, para que el color no sea la única pista', () => {
    expect(badge(ell, 'start', 10).querySelector('text')?.textContent).toBe('S')
    expect(badge(poly, 'top', 10).querySelector('text')?.textContent).toBe('T')
  })

  test('mano, pie y presas sin rol no llevan letra, ni tampoco si no se pide', () => {
    expect(badge(ell, 'hand', 10).querySelector('text')).toBeNull()
    expect(badge(ell, 'foot', 10).querySelector('text')).toBeNull()
    expect(badge(ell, null, 10).querySelector('text')).toBeNull()
    expect(badge(ell, 'start').querySelector('text')).toBeNull()
  })

  test('la letra queda encima de la presa', () => {
    expect(badge(ell, 'start', 10).querySelector('[data-badge]')!.getAttribute('transform')).toBe('translate(100 168)')
    expect(badge(poly, 'top', 10).querySelector('[data-badge]')!.getAttribute('transform')).toBe('translate(30 18)')
  })

  test('la máscara solo abarca la presa y su trazo: si cubre el muro, cada toque lo repinta entero', () => {
    const c = svg(<HoldShapeView shape={ellipse} role="hand" />)
    const at = (el: Element) => ['x', 'y', 'width', 'height'].map((k) => Number(el.getAttribute(k)))
    const [x, y, w, h] = at(c.querySelector('mask')!) as [number, number, number, number]
    expect(x).toBeLessThan(40)
    expect(y).toBeLessThan(50)
    expect(x + w).toBeGreaterThan(60)
    expect(y + h).toBeGreaterThan(70)
    expect(Math.max(w, h)).toBeLessThan(700)
    expect(at(c.querySelector('mask rect')!)).toEqual([x, y, w, h])
  })
})
