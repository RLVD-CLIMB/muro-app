import { act, fireEvent, render, waitFor } from '@testing-library/react'
import type { Hold, Panel, WallData } from '../data/walls.ts'
import { liftFinger } from '../test/finger.ts'
import { WallViewer, zoomOptions } from './WallViewer.tsx'

const panel = (over: Partial<Panel>): Panel => ({
  id: 'p1', version_id: 'v1', position: 1, name: 'Frontal', angle_deg: 30, image_path: 'v1/p1.jpg',
  width_px: 1000, height_px: 1200, grid_cols: 10, grid_rows: 12, px_per_step: 100,
  outline: [{ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 1000, y: 1200 }, { x: 0, y: 1200 }],
  offset_x: 0, offset_y: 0, ...over,
})
const hold = (id: string, panelId: string, cx: number, cy: number, r = 20): Hold => ({
  id, panelId, kind: 'hold', shape: { type: 'ellipse', cx, cy, rx: r, ry: r, rot: 0 },
})

const data: WallData = {
  version: { id: 'v1', site_id: 's1', name: 'Noviembre', created_at: '', published_at: '2026-11-01', is_active: true, is_private: false, ends_on: null },
  panels: [panel({ id: 'p1' }), panel({ id: 'p2', position: 2, offset_x: 1000, px_per_step: 50, width_px: 500, height_px: 600,
    outline: [{ x: 0, y: 0 }, { x: 500, y: 0 }, { x: 500, y: 600 }, { x: 0, y: 600 }] })],
  holds: [hold('h1', 'p1', 200, 300), hold('h2', 'p1', 600, 900), hold('h3', 'p2', 100, 100)],
}
const imageUrl = (p: Panel) => `https://fotos.test/${p.image_path}`

describe('WallViewer', () => {
  test('dibuja cada panel en su sitio y a la escala común', () => {
    const { container } = render(<WallViewer data={data} roles={{}} imageUrl={imageUrl} />)
    const groups = container.querySelectorAll('g[data-panel]')
    expect(groups).toHaveLength(2)
    expect(groups[0]!.getAttribute('transform')).toBe('translate(0 0) scale(1)')
    expect(groups[1]!.getAttribute('transform')).toBe('translate(1000 0) scale(2)')
    expect(container.querySelector('svg')!.getAttribute('viewBox')).toBe('0 0 2000 1200')
  })

  test('solo dibuja las presas del bloque, cada una con su rol', () => {
    const { container } = render(<WallViewer data={data} roles={{ h1: 'start', h3: 'top' }} imageUrl={imageUrl} />)
    expect(container.querySelectorAll('[data-role]')).toHaveLength(2)
    expect(container.querySelector('[data-hold="h1"] [data-role="start"]')).not.toBeNull()
    expect(container.querySelector('[data-hold="h3"] [data-role="top"]')).not.toBeNull()
  })

  test('modo foco: el muro en gris y oscuro, y las presas del bloque a todo color', () => {
    const { container } = render(<WallViewer data={data} roles={{ h1: 'hand', h3: 'foot' }} focus imageUrl={imageUrl} />)
    // Cada panel: foto de fondo con el filtro de foco
    const bases = container.querySelectorAll('image[data-layer="base"]')
    expect(bases).toHaveLength(2)
    bases.forEach((img) => expect(img.getAttribute('filter')).toBe('url(#muro-foco)'))
    // Encima, la foto a color recortada a las presas marcadas de ese panel
    const color = container.querySelectorAll('image[data-layer="color"]')
    expect(color).toHaveLength(2)
    expect(container.querySelector('clipPath[id="presas-p1"] ellipse')).not.toBeNull()
    expect(container.querySelectorAll('clipPath[id="presas-p1"] ellipse')).toHaveLength(1)
  })

  test('sin modo foco no hay filtro', () => {
    const { container } = render(<WallViewer data={data} roles={{ h1: 'hand' }} imageUrl={imageUrl} />)
    expect(container.querySelector('image[data-layer="base"]')!.getAttribute('filter')).toBeNull()
    expect(container.querySelector('image[data-layer="color"]')).toBeNull()
  })

  const neutral = (c: HTMLElement) => [...c.querySelectorAll('path[data-neutral]')]
  const holdsIn = (paths: Element[]) => paths.reduce((n, p) => n + p.getAttribute('d')!.match(/M/g)!.length, 0)

  test('en modo edición se ven todas las presas: las sin marcar, juntas por zonas', () => {
    const near = { ...data, holds: [...data.holds, hold('h4', 'p1', 230, 330)] }
    const { container } = render(<WallViewer data={near} roles={{}} showAllHolds imageUrl={imageUrl} />)
    expect(holdsIn(neutral(container))).toBe(4)
    expect(neutral(container)).toHaveLength(3) // h1 y h4 están juntas; h2, en otra zona; h3, en el otro panel
    expect(container.querySelectorAll('[data-hold]')).toHaveLength(0)
  })

  test('una presa marcada sale del trazo de su zona y se dibuja aparte; las demás zonas ni se tocan', () => {
    const near = { ...data, holds: [...data.holds, hold('h4', 'p1', 230, 330)] }
    const { container, rerender } = render(<WallViewer data={near} roles={{}} showAllHolds imageUrl={imageUrl} />)
    const before = neutral(container), paths = before.map((n) => n.getAttribute('d'))
    rerender(<WallViewer data={near} roles={{ h1: 'hand' }} showAllHolds imageUrl={imageUrl} />)
    const after = neutral(container)
    expect(after).toEqual(before) // los mismos elementos: no se rehacen
    expect(after.map((n, i) => n.getAttribute('d') === paths[i])).toEqual([false, true, true])
    expect(holdsIn(after)).toBe(3)
    expect(container.querySelectorAll('[data-hold]')).toHaveLength(1)
  })

  test('tocar sobre una presa la selecciona; tocar lejos, no', () => {
    const onHoldTap = vi.fn()
    const onWallTap = vi.fn()
    const { container } = render(
      <WallViewer data={data} roles={{}} imageUrl={imageUrl} onHoldTap={onHoldTap} onWallTap={onWallTap} />,
    )
    const svg = container.querySelector('svg')!
    // El SVG se dibuja a 1 px por unidad de muro
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 2000, height: 1200, right: 2000, bottom: 1200, x: 0, y: 0, toJSON: () => ({}) })

    fireEvent.pointerDown(svg, { clientX: 205, clientY: 300 })
    fireEvent.pointerUp(svg, { clientX: 205, clientY: 300 })
    expect(onHoldTap).toHaveBeenCalledWith(data.holds[0])
    expect(onWallTap).toHaveBeenLastCalledWith({ x: 205, y: 300 })

    onHoldTap.mockClear()
    fireEvent.pointerDown(svg, { clientX: 400, clientY: 600 })
    fireEvent.pointerUp(svg, { clientX: 400, clientY: 600 })
    expect(onHoldTap).not.toHaveBeenCalled()
  })

  test('tapRadiusPx reduce la distancia a la que se elige una presa', () => {
    const onTap = vi.fn()
    const { container } = render(<WallViewer data={data} roles={{}} imageUrl={imageUrl} onTap={onTap} tapRadiusPx={6} />)
    const svg = container.querySelector('svg')!
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 2000, height: 1200, right: 2000, bottom: 1200, x: 0, y: 0, toJSON: () => ({}) })
    const tap = (x: number) => {
      fireEvent.pointerDown(svg, { clientX: x, clientY: 300 })
      fireEvent.pointerUp(svg, { clientX: x, clientY: 300 })
    }
    tap(225) // a 5 px del borde de h1
    expect(onTap).toHaveBeenLastCalledWith({ x: 225, y: 300 }, data.holds[0])
    tap(230) // a 10 px
    expect(onTap).toHaveBeenLastCalledWith({ x: 230, y: 300 }, null)
  })

  test('onTap recibe el punto y la presa (o null)', () => {
    const onTap = vi.fn()
    const { container } = render(<WallViewer data={data} roles={{}} imageUrl={imageUrl} onTap={onTap} />)
    const svg = container.querySelector('svg')!
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 2000, height: 1200, right: 2000, bottom: 1200, x: 0, y: 0, toJSON: () => ({}) })
    fireEvent.pointerDown(svg, { clientX: 205, clientY: 300 })
    fireEvent.pointerUp(svg, { clientX: 205, clientY: 300 })
    expect(onTap).toHaveBeenLastCalledWith({ x: 205, y: 300 }, data.holds[0])
    fireEvent.pointerDown(svg, { clientX: 400, clientY: 600 })
    fireEvent.pointerUp(svg, { clientX: 400, clientY: 600 })
    expect(onTap).toHaveBeenLastCalledWith({ x: 400, y: 600 }, null)
  })

  test('tocar una presa del segundo panel usa su escala', () => {
    const onHoldTap = vi.fn()
    const { container } = render(<WallViewer data={data} roles={{}} imageUrl={imageUrl} onHoldTap={onHoldTap} />)
    const svg = container.querySelector('svg')!
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 2000, height: 1200, right: 2000, bottom: 1200, x: 0, y: 0, toJSON: () => ({}) })
    // h3 está en (100,100) px de su foto → (1000 + 200, 200) en el muro
    fireEvent.pointerDown(svg, { clientX: 1200, clientY: 200 })
    fireEvent.pointerUp(svg, { clientX: 1200, clientY: 200 })
    expect(onHoldTap).toHaveBeenCalledWith(data.holds[2])
  })

  test('al mantener el dedo aparece la lupa y al soltar desaparece y elige la presa', () => {
    vi.useFakeTimers()
    try {
      const onHoldTap = vi.fn()
      const { container, queryByTestId } = render(
        <WallViewer data={data} roles={{}} loupe imageUrl={imageUrl} onHoldTap={onHoldTap} />,
      )
      const svg = container.querySelector('svg')!
      svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 2000, height: 1200, right: 2000, bottom: 1200, x: 0, y: 0, toJSON: () => ({}) })
      fireEvent.pointerDown(svg, { clientX: 205, clientY: 300 })
      expect(queryByTestId('lupa')).toBeNull()
      act(() => { vi.advanceTimersByTime(400) }) // un toque con calma no la saca
      expect(queryByTestId('lupa')).toBeNull()
      act(() => { vi.advanceTimersByTime(150) })
      expect(queryByTestId('lupa')).not.toBeNull()
      fireEvent.pointerUp(svg, { clientX: 205, clientY: 300 })
      expect(queryByTestId('lupa')).toBeNull()
      expect(onHoldTap).toHaveBeenCalledWith(data.holds[0])
    } finally {
      vi.useRealTimers()
    }
  })

  test('arrastrar para mover el muro no cuenta como toque', () => {
    const onHoldTap = vi.fn()
    const { container } = render(<WallViewer data={data} roles={{}} imageUrl={imageUrl} onHoldTap={onHoldTap} />)
    const svg = container.querySelector('svg')!
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 2000, height: 1200, right: 2000, bottom: 1200, x: 0, y: 0, toJSON: () => ({}) })
    fireEvent.pointerDown(svg, { clientX: 150, clientY: 300 })
    fireEvent.pointerUp(svg, { clientX: 205, clientY: 300 })
    expect(onHoldTap).not.toHaveBeenCalled()
  })
})

test('mientras se mueve, el muro va en su propia capa; al parar la suelta y se vuelve a pintar nítido', () => {
  vi.useFakeTimers()
  try {
    const { container } = render(<WallViewer data={data} roles={{}} imageUrl={imageUrl} />)
    const content = container.querySelector('.wall-content')!
    expect(content).not.toHaveClass('moving')
    act(() => { fireEvent.wheel(container.querySelector('.wall-viewport')!, { deltaY: -100, ctrlKey: true }) })
    expect(content).toHaveClass('moving')
    act(() => { vi.advanceTimersByTime(1000) })
    expect(content).not.toHaveClass('moving')
  } finally { vi.useRealTimers() }
})

describe('zoomOptions', () => {
  test('al elegir presas, el doble toque no hace zoom (cambiaría el rol dos veces)', () => {
    expect(zoomOptions(true, false).doubleClick.disabled).toBe(true)
  })
  test('solo viendo, el doble toque acerca y, ya ampliado, vuelve a la pared entera', () => {
    expect(zoomOptions(false, false).doubleClick).toMatchObject({ disabled: false, mode: 'zoomIn' })
    expect(zoomOptions(false, true).doubleClick).toMatchObject({ disabled: false, mode: 'reset' })
  })
})

describe('con el dedo', () => {
  function setup(over: Partial<React.ComponentProps<typeof WallViewer>> = {}) {
    const onHoldTap = vi.fn(), onZoomChange = vi.fn()
    const utils = render(<WallViewer data={data} roles={{}} loupe imageUrl={imageUrl} onHoldTap={onHoldTap} onZoomChange={onZoomChange} {...over} />)
    const svg = utils.container.querySelector('svg')!
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 2000, height: 1200, right: 2000, bottom: 1200, x: 0, y: 0, toJSON: () => ({}) })
    const finger = (id: number, x: number, y: number, at: Element = svg) => {
      const e = { pointerId: id, pointerType: 'touch', isPrimary: id === 1 }
      return {
        down: () => fireEvent.pointerDown(at, { ...e, clientX: x, clientY: y }),
        move: (dx: number) => fireEvent.pointerMove(svg, { ...e, clientX: x + dx, clientY: y }),
        up: () => { fireEvent.pointerUp(svg, { ...e, clientX: x, clientY: y }); liftFinger(svg) },
      }
    }
    return { ...utils, svg, onHoldTap, onZoomChange, finger }
  }
  afterEach(() => { vi.useRealTimers() })

  test('pellizcar ni saca la lupa ni marca, aunque un dedo se quede quieto', () => {
    vi.useFakeTimers()
    const { finger, onHoldTap, onZoomChange, queryByTestId } = setup()
    const still = finger(1, 205, 300), other = finger(2, 400, 300)
    still.down(); other.down(); other.move(60)
    act(() => { vi.advanceTimersByTime(700) })
    expect(queryByTestId('lupa')).toBeNull()
    other.up(); still.up()
    act(() => { vi.advanceTimersByTime(700) })
    expect(onHoldTap).not.toHaveBeenCalled()
    expect(onZoomChange).not.toHaveBeenCalledWith(true)
  })

  test('un segundo dedo quita la lupa que ya estaba', () => {
    vi.useFakeTimers()
    const { finger, queryByTestId } = setup()
    finger(1, 205, 300).down()
    act(() => { vi.advanceTimersByTime(600) })
    expect(queryByTestId('lupa')).not.toBeNull()
    finger(2, 400, 300).down()
    expect(queryByTestId('lupa')).toBeNull()
  })

  test('con la pared entera, el primer toque acerca y el segundo marca; un doble toque rápido solo acerca', () => {
    vi.useFakeTimers()
    const { finger, onHoldTap, onZoomChange } = setup()
    const f = finger(1, 205, 300)
    f.down(); f.up()
    act(() => { vi.advanceTimersByTime(150) })
    f.down(); f.up()
    act(() => { vi.advanceTimersByTime(600) })
    expect(onHoldTap).not.toHaveBeenCalled()
    expect(onZoomChange).toHaveBeenLastCalledWith(true)
    f.down(); f.up()
    expect(onHoldTap).toHaveBeenCalledExactlyOnceWith(data.holds[0])
  })

  test('ampliado, un doble toque vuelve a la pared entera y avisa para deshacer lo que marcó el primero', () => {
    vi.useFakeTimers()
    const onTapUndone = vi.fn()
    const { finger, onHoldTap, onZoomChange } = setup({ onTapUndone })
    const f = finger(1, 205, 300), gap = finger(1, 400, 600)
    const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })
    f.down(); f.up(); wait(600)
    f.down(); f.up(); wait(150); f.down(); f.up(); wait(600)
    expect(onHoldTap).toHaveBeenCalledTimes(1)
    expect(onTapUndone).toHaveBeenCalledTimes(1)
    expect(onZoomChange).toHaveBeenLastCalledWith(false)
    // Otra vez, sobre un hueco: no hay nada que deshacer
    gap.down(); gap.up(); wait(600)
    expect(onZoomChange).toHaveBeenLastCalledWith(true)
    gap.down(); gap.up(); wait(150); gap.down(); gap.up(); wait(600)
    expect(onZoomChange).toHaveBeenLastCalledWith(false)
    expect(onTapUndone).toHaveBeenCalledTimes(1)
  })

  test('onTap espera a saber si es un doble toque; dos toques seguidos en sitios distintos cuentan los dos', () => {
    vi.useFakeTimers()
    const onTap = vi.fn()
    const { finger, onZoomChange } = setup({ onHoldTap: undefined, onTap })
    const f = finger(1, 205, 300), g = finger(1, 600, 900)
    const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })
    f.down(); f.up(); wait(600)
    f.down(); f.up(); wait(100); g.down(); g.up(); wait(600)
    expect(onTap.mock.calls.map(([, h]) => h?.id)).toEqual(['h1', 'h2'])
    f.down(); f.up(); wait(150); f.down(); f.up(); wait(600)
    expect(onTap).toHaveBeenCalledTimes(2)
    expect(onZoomChange).toHaveBeenLastCalledWith(false)
  })

  test('con la pared entera, tocar la presa elegida también acerca', async () => {
    const { container, finger, onZoomChange } = setup({ roles: { h1: 'hand' }, drag: { holdId: 'h1', onDrag: vi.fn(), onDragEnd: vi.fn() } })
    const f = finger(1, 205, 300, container.querySelector('[data-drag]')!)
    f.down(); f.up()
    await waitFor(() => expect(onZoomChange).toHaveBeenLastCalledWith(true))
  })

  test('con la lupa a la vista, soltar marca la presa que enseña', () => {
    vi.useFakeTimers()
    const { finger, onHoldTap } = setup()
    const f = finger(1, 205, 300)
    f.down()
    act(() => { vi.advanceTimersByTime(600) })
    f.up()
    expect(onHoldTap).toHaveBeenCalledExactlyOnceWith(data.holds[0])
  })

  test('pellizcar con un dedo sobre la presa elegida no la mueve', () => {
    const onDrag = vi.fn()
    const { container, finger } = setup({ roles: { h1: 'hand' }, drag: { holdId: 'h1', onDrag, onDragEnd: vi.fn() } })
    const onHold = finger(1, 205, 300, container.querySelector('[data-drag]')!)
    onHold.down(); finger(2, 400, 300).down(); onHold.move(40)
    expect(onDrag).not.toHaveBeenCalled()
  })
})
