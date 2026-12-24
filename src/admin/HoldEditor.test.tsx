import { MemoryRouter } from 'react-router'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { liftFinger } from '../test/finger.ts'
import userEvent from '@testing-library/user-event'
import type { Hold, Panel, WallData } from '../data/walls.ts'
import { DEFAULT_HOLD_RADIUS } from './holdEdits.ts'
import type { HoldShape } from '../lib/geometry/shapes.ts'
import { HoldEditor } from './HoldEditor.tsx'

const mocks = vi.hoisted(() => ({ contourAt: vi.fn(), contourHolds: vi.fn(), detectHolds: vi.fn(), releaseDetector: vi.fn() }))
vi.mock('../lib/detect/detectHolds.ts', () => ({ detectHolds: mocks.detectHolds, releaseDetector: mocks.releaseDetector }))
vi.mock('../lib/detect/segmentHolds.ts', () => ({ contourAt: mocks.contourAt, contourHolds: mocks.contourHolds }))

const POLYGON: HoldShape = { type: 'polygon', points: [{ x: 580, y: 580 }, { x: 620, y: 580 }, { x: 600, y: 620 }] }
/** Triángulo alrededor del centro de una elipse */
const triangle = (s: HoldShape): HoldShape => {
  if (s.type !== 'ellipse') return s
  return { type: 'polygon', points: [{ x: s.cx - 10, y: s.cy - 10 }, { x: s.cx + 10, y: s.cy - 10 }, { x: s.cx, y: s.cy + 10 }] }
}

beforeEach(() => {
  mocks.contourAt.mockReset().mockResolvedValue(null)
  mocks.detectHolds.mockReset().mockResolvedValue({ shapes: [], candidates: [], doubtful: [], ms: 0, provider: 'wasm', inputSize: 1 })
  mocks.contourHolds.mockReset().mockImplementation(async (_image: Blob, shapes: HoldShape[]) => shapes.map(triangle))
  vi.stubGlobal('fetch', vi.fn(async () => new Response('foto')))
})
afterEach(() => vi.unstubAllGlobals())

function deferred<T>() {
  let resolve!: (v: T) => void
  const promise = new Promise<T>((r) => { resolve = r })
  return { promise, resolve }
}

const panel = (over: Partial<Panel>): Panel => ({
  id: 'p1', version_id: 'v', position: 1, name: 'Frontal', angle_deg: 0, image_path: 'x',
  width_px: 1000, height_px: 1000, grid_cols: 10, grid_rows: 10, px_per_step: 100,
  outline: [{ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 1000, y: 1000 }, { x: 0, y: 1000 }],
  offset_x: 0, offset_y: 0, ...over,
})
const hold: Hold = { id: 'h1', panelId: 'p1', kind: 'hold', shape: { type: 'ellipse', cx: 200, cy: 200, rx: 20, ry: 20, rot: 0 } }
const data: WallData = {
  version: { id: 'v', site_id: 's1', name: 'Mayo', created_at: '', published_at: null, is_active: false, is_private: false, ends_on: null },
  panels: [panel({}), panel({ id: 'p2', name: 'Derecha', offset_x: 1000, px_per_step: 50, width_px: 500, height_px: 500,
    // Contorno triangular: la esquina inferior derecha de su foto queda fuera del panel
    outline: [{ x: 0, y: 0 }, { x: 500, y: 0 }, { x: 0, y: 500 }] })],
  holds: [hold],
}

function setup(onSave = vi.fn(async (_changes: unknown) => {}), wall: WallData = data) {
  const onClose = vi.fn()
  const utils = render(<HoldEditor data={wall} imageUrl={(p) => `blob:${p.id}`} onSave={onSave} onClose={onClose} />, { wrapper: MemoryRouter })
  const svg = utils.container.querySelector('svg.wall-svg') as SVGSVGElement
  // Muro de 2000×1000 unidades dibujado a 1 px por unidad
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 2000, height: 1000, right: 2000, bottom: 1000, x: 0, y: 0, toJSON: () => ({}) })
  const tap = (x: number, y: number) => {
    fireEvent.pointerDown(svg, { clientX: x, clientY: y })
    fireEvent.pointerUp(svg, { clientX: x, clientY: y })
  }
  /** Toca un hueco y espera a que se añada la presa */
  const add = async (x: number, y: number, total: string) => {
    tap(x, y)
    await screen.findByText(total)
  }
  return { ...utils, onSave, onClose, tap, add }
}

const button = (name: string | RegExp) => screen.getByRole('button', { name })

describe('HoldEditor', () => {
  test('cuenta las presas', () => {
    setup()
    expect(screen.getByText('1 presa')).toBeInTheDocument()
  })

  test('en modo añadir, tocar en un panel crea una presa ahí y la selecciona', async () => {
    const user = userEvent.setup()
    const { add, onSave } = setup()
    await add(1300, 400, '2 presas') // panel p2, escala 2 → (150, 200) en su foto
    expect(screen.getByText(/Presa seleccionada/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Guardar/ }))
    const changes = onSave.mock.calls[0]![0] as unknown as { created: Hold[] }
    expect(changes.created).toHaveLength(1)
    expect(changes.created[0]).toMatchObject({
      panelId: 'p2', shape: { type: 'ellipse', cx: 150, cy: 200, rx: DEFAULT_HOLD_RADIUS / 2 },
    })
  })

  test('tocar fuera del contorno de los paneles no crea nada', () => {
    const { tap } = setup()
    tap(1900, 900) // dentro de la foto de p2, pero fuera de su triángulo
    expect(screen.getByText('1 presa')).toBeInTheDocument()
    expect(screen.queryByText(/Presa seleccionada/)).not.toBeInTheDocument()
  })

  test('tocar una presa existente la selecciona en vez de crear otra', () => {
    const { tap } = setup()
    tap(205, 200)
    expect(screen.getByText('1 presa')).toBeInTheDocument()
    expect(screen.getByText(/Presa seleccionada/)).toBeInTheDocument()
  })

  test('«Soltar» deselecciona la presa elegida', () => {
    const { tap } = setup()
    tap(205, 200)
    fireEvent.click(screen.getByRole('button', { name: 'Soltar' }))
    expect(screen.queryByText(/Presa seleccionada/)).not.toBeInTheDocument()
  })

  test('en modo añadir, tocar cerca pero fuera de una presa añade otra en vez de seleccionar la vecina', async () => {
    const { add } = setup()
    await add(235, 200, '2 presas') // a 15 px del borde de h1
  })

  test('con "Añadir" desactivado, tocar cerca de una presa la selecciona', async () => {
    const user = userEvent.setup()
    const { tap } = setup()
    await user.click(screen.getByRole('button', { name: 'Añadir presas' }))
    tap(235, 200)
    expect(screen.getByText(/Presa seleccionada/)).toBeInTheDocument()
  })

  test('con "Añadir" desactivado, tocar un hueco solo deselecciona', async () => {
    const user = userEvent.setup()
    const { tap } = setup()
    await user.click(screen.getByRole('button', { name: 'Añadir presas' }))
    tap(600, 600)
    expect(screen.getByText('1 presa')).toBeInTheDocument()
  })

  test('ajustar: mover, tamaño, giro y volumen', async () => {
    const user = userEvent.setup()
    const { tap, onSave } = setup()
    tap(205, 200)
    await user.click(screen.getByRole('button', { name: 'Mover a la derecha' }))
    fireEvent.change(screen.getByLabelText('Ancho'), { target: { value: '100' } })
    fireEvent.change(screen.getByLabelText('Giro'), { target: { value: '45' } })
    await user.click(screen.getByRole('checkbox', { name: 'Es un volumen' }))
    await user.click(screen.getByRole('button', { name: /Guardar/ }))
    const changes = onSave.mock.calls[0]![0] as unknown as { updated: Hold[] }
    expect(changes.updated[0]).toMatchObject({ id: 'h1', kind: 'volume', shape: { cx: 205, rx: 50, rot: 45 } })
  })

  test('borrar una presa', async () => {
    const user = userEvent.setup()
    const { tap, onSave } = setup()
    tap(205, 200)
    await user.click(screen.getByRole('button', { name: 'Borrar presa' }))
    expect(screen.getByText('0 presas')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Guardar/ }))
    expect(onSave).toHaveBeenCalledWith({ created: [], updated: [], deleted: ['h1'] })
  })

  test('el botón de guardar dice cuántos cambios hay y se desactiva sin cambios', async () => {
    const { add } = setup()
    expect(screen.getByRole('button', { name: /Guardar/ })).toBeDisabled()
    await add(600, 600, '2 presas')
    expect(screen.getByRole('button', { name: 'Guardar (1 cambio)' })).toBeEnabled()
  })

  test('si guardar falla, muestra el motivo y conserva los cambios', async () => {
    const user = userEvent.setup()
    const { tap } = setup(vi.fn(async () => { throw new Error('Una de las presas que quieres borrar se usa en 2 bloques; no se puede borrar') }))
    tap(205, 200)
    await user.click(screen.getByRole('button', { name: 'Borrar presa' }))
    await user.click(screen.getByRole('button', { name: /Guardar/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('se usa en 2 bloques')
    expect(screen.getByRole('button', { name: /Guardar/ })).toBeEnabled()
  })

  describe('añadir con un toque', () => {
    test('añade el contorno calculado en el punto de la foto del panel', async () => {
      const user = userEvent.setup()
      mocks.contourAt.mockResolvedValue(POLYGON)
      const { add, onSave } = setup()
      await add(1300, 400, '2 presas')
      expect(fetch).toHaveBeenCalledWith('blob:p2')
      expect(mocks.contourAt).toHaveBeenCalledWith(expect.anything(), { x: 150, y: 200 })
      expect(screen.getByText(/Presa seleccionada · Derecha/)).toBeInTheDocument()
      await user.click(button(/Guardar/))
      const changes = onSave.mock.calls[0]![0] as unknown as { created: Hold[] }
      expect(changes.created).toEqual([{ id: expect.any(String), panelId: 'p2', kind: 'hold', shape: POLYGON }])
    })

    test('sin contorno reconocible añade un círculo y avisa', async () => {
      const { add } = setup()
      await add(600, 600, '2 presas')
      expect(screen.getByRole('status')).toHaveTextContent('se ha añadido un círculo')
      expect(screen.getByLabelText('Ancho')).toBeInTheDocument()
    })

    test('si el cálculo falla añade un círculo y avisa', async () => {
      mocks.contourAt.mockRejectedValue(new Error('sin memoria'))
      const { add } = setup()
      await add(600, 600, '2 presas')
      expect(screen.getByRole('status')).toHaveTextContent('se ha añadido un círculo')
      expect(screen.getByLabelText('Ancho')).toBeInTheDocument()
    })

    test('si la foto no se puede descargar añade un círculo', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => new Response('no', { status: 404 })))
      const { add } = setup()
      await add(600, 600, '2 presas')
      expect(mocks.contourAt).not.toHaveBeenCalled()
      expect(screen.getByRole('status')).toHaveTextContent('se ha añadido un círculo')
    })

    test('mientras calcula lo dice e ignora otros toques para añadir', async () => {
      const pending = deferred<HoldShape | null>()
      mocks.contourAt.mockReturnValue(pending.promise)
      const { tap } = setup()
      tap(600, 600)
      expect(screen.queryByRole('status')).not.toBeInTheDocument()
      tap(800, 800)
      expect(screen.getByText('Calculando contorno…')).toBeInTheDocument()
      expect(screen.getByRole('status')).toHaveTextContent('Espera a que termine el contorno anterior')
      await act(async () => pending.resolve(POLYGON))
      expect(mocks.contourAt).toHaveBeenCalledTimes(1)
      expect(screen.getByText('2 presas')).toBeInTheDocument()
      expect(screen.queryByText('Calculando contorno…')).not.toBeInTheDocument()
      expect(screen.queryByText('Espera a que termine el contorno anterior')).not.toBeInTheDocument()
    })

    test('si mientras calcula se selecciona otra presa, la selección no cambia', async () => {
      const pending = deferred<HoldShape | null>()
      mocks.contourAt.mockReturnValue(pending.promise)
      const { tap } = setup()
      tap(1300, 400) // añadir en el panel Derecha
      tap(205, 200) // seleccionar la presa del panel Frontal
      await act(async () => pending.resolve(POLYGON))
      expect(screen.getByText('2 presas')).toBeInTheDocument()
      expect(screen.getByText('Presa seleccionada · Frontal')).toBeInTheDocument()
    })

    test('cerrar antes de que termine no da errores ni guarda nada', async () => {
      const user = userEvent.setup()
      const errors = vi.spyOn(console, 'error')
      const pending = deferred<HoldShape | null>()
      mocks.contourAt.mockReturnValue(pending.promise)
      const { tap, onSave, onClose, unmount } = setup()
      tap(600, 600)
      await user.click(button('Cerrar'))
      expect(onClose).toHaveBeenCalled()
      unmount()
      await act(async () => pending.resolve(POLYGON))
      expect(onSave).not.toHaveBeenCalled()
      expect(errors).not.toHaveBeenCalled()
      errors.mockRestore()
    })
  })

  describe('Deshacer', () => {
    test('está desactivado sin historial', () => {
      setup()
      expect(button('Deshacer')).toBeDisabled()
    })

    test('revierte añadir, mover, cambiar y borrar, de una en una', async () => {
      const user = userEvent.setup()
      const { add, tap } = setup()
      tap(205, 200)
      await user.click(button('Mover a la derecha'))
      await user.click(screen.getByRole('checkbox', { name: 'Es un volumen' }))
      await user.click(button('Borrar presa'))
      await add(600, 600, '1 presa')

      await user.click(button('Deshacer')) // añadir
      expect(screen.getByText('0 presas')).toBeInTheDocument()
      await user.click(button('Deshacer')) // borrar
      expect(screen.getByText('1 presa')).toBeInTheDocument()
      expect(button('Guardar (1 cambio)')).toBeEnabled()
      await user.click(button('Deshacer')) // volumen
      await user.click(button('Deshacer')) // mover
      expect(button('Guardar')).toBeDisabled()
      expect(button('Deshacer')).toBeDisabled()
    })

    test('un arrastre del control deslizante se deshace de una vez', async () => {
      const user = userEvent.setup()
      const { tap } = setup()
      tap(205, 200)
      const width = screen.getByLabelText('Ancho')
      fireEvent.pointerDown(width)
      fireEvent.change(width, { target: { value: '60' } })
      fireEvent.change(width, { target: { value: '80' } })
      fireEvent.pointerDown(width)
      fireEvent.change(width, { target: { value: '100' } })
      await user.click(button('Deshacer'))
      expect(screen.getByLabelText('Ancho')).toHaveValue('80')
      await user.click(button('Deshacer'))
      expect(screen.getByLabelText('Ancho')).toHaveValue('40')
      expect(button('Deshacer')).toBeDisabled()
    })

    test('después de guardar, deshacer un alta la deja como baja pendiente', async () => {
      const user = userEvent.setup()
      const { add, onSave } = setup()
      await add(600, 600, '2 presas')
      await user.click(button(/Guardar/))
      const id = (onSave.mock.calls[0]![0] as unknown as { created: Hold[] }).created[0]!.id
      await user.click(button('Deshacer'))
      await user.click(button('Guardar (1 cambio)'))
      expect(onSave).toHaveBeenLastCalledWith({ created: [], updated: [], deleted: [id] })
      expect(button('Guardar')).toBeDisabled()
    })

    test('después de guardar, deshacer un borrado vuelve a crear la presa con su id', async () => {
      const user = userEvent.setup()
      const { tap, onSave } = setup()
      tap(205, 200)
      await user.click(button('Borrar presa'))
      await user.click(button(/Guardar/))
      await user.click(button('Deshacer'))
      await user.click(button('Guardar (1 cambio)'))
      expect(onSave).toHaveBeenLastCalledWith({ created: [hold], updated: [], deleted: [] })
    })
  })

  describe('Ajustar contornos', () => {
    const wall: WallData = {
      ...data,
      holds: [
        hold,
        { id: 'h2', panelId: 'p2', kind: 'volume', shape: { type: 'ellipse', cx: 100, cy: 100, rx: 30, ry: 20, rot: 15 } },
        { id: 'h3', panelId: 'p1', kind: 'hold', shape: POLYGON },
      ],
    }
    type Changes = { created: Hold[]; updated: Hold[]; deleted: string[] }

    test('cambia solo la forma de las elipses, panel a panel, y no guarda solo', async () => {
      const user = userEvent.setup()
      const { onSave } = setup(undefined, wall)
      await user.click(button('Ajustar contornos'))
      expect(await screen.findByRole('button', { name: 'Guardar (2 cambios)' })).toBeEnabled()
      expect(onSave).not.toHaveBeenCalled()
      expect(vi.mocked(fetch).mock.calls).toEqual([['blob:p1'], ['blob:p2']])
      expect(mocks.contourHolds.mock.calls.map((c) => c[1])).toEqual([[hold.shape], [wall.holds[1]!.shape]])

      await user.click(button(/Guardar/))
      const changes = onSave.mock.calls[0]![0] as unknown as Changes
      expect(changes.created).toEqual([])
      expect(changes.deleted).toEqual([])
      expect(changes.updated).toEqual([
        { ...hold, shape: triangle(hold.shape) },
        { ...wall.holds[1], shape: triangle(wall.holds[1]!.shape) },
      ])
      // Ya no quedan elipses
      expect(button('Ajustar contornos')).toBeDisabled()
    })

    test('repetirlo con presas que siguen en elipse no genera cambios', async () => {
      const user = userEvent.setup()
      mocks.contourHolds.mockImplementation(async (_image: Blob, shapes: HoldShape[]) => structuredClone(shapes))
      setup(undefined, wall)
      await user.click(button('Ajustar contornos'))
      await user.click(button('Ajustar contornos'))
      expect(mocks.contourHolds).toHaveBeenCalledTimes(4)
      expect(button('Guardar')).toBeDisabled()
      expect(button('Deshacer')).toBeDisabled()
      expect(screen.getByRole('status')).toHaveTextContent('No hay contornos nuevos')
    })

    test('muestra el progreso, ignora toques para añadir y se deshace de una vez', async () => {
      const user = userEvent.setup()
      const first = deferred<HoldShape[]>()
      mocks.contourHolds.mockImplementationOnce((_image: Blob, _shapes: HoldShape[], onProgress: (d: number, t: number) => void) => {
        onProgress(3, 14)
        return first.promise
      })
      const { tap } = setup(undefined, wall)
      await user.click(button('Ajustar contornos'))
      expect(screen.getByText('Contornos: panel 1 de 2 · 3 de 14')).toBeInTheDocument()
      expect(button('Ajustar contornos')).toBeDisabled()
      tap(600, 600)
      expect(mocks.contourAt).not.toHaveBeenCalled()
      await act(async () => first.resolve([triangle(hold.shape)]))
      expect(button('Guardar (2 cambios)')).toBeEnabled()
      await user.click(button('Deshacer'))
      expect(button('Guardar')).toBeDisabled()
    })

    test('no pisa una presa movida mientras calculaba', async () => {
      const user = userEvent.setup()
      const first = deferred<HoldShape[]>()
      mocks.contourHolds.mockReturnValueOnce(first.promise)
      const { tap, onSave } = setup(undefined, wall)
      await user.click(button('Ajustar contornos'))
      tap(205, 200)
      await user.click(button('Mover a la derecha'))
      await act(async () => first.resolve([triangle(hold.shape)]))
      await user.click(button(/Guardar/))
      const changes = onSave.mock.calls[0]![0] as unknown as Changes
      expect(changes.updated[0]).toMatchObject({ id: 'h1', shape: { type: 'ellipse', cx: 205 } })
    })

    test('si lo calculado ya no sirve, no apunta historial ni dice que ha ajustado', async () => {
      const user = userEvent.setup()
      const first = deferred<HoldShape[]>()
      mocks.contourHolds.mockReturnValueOnce(first.promise)
      const { tap } = setup()
      await user.click(button('Ajustar contornos'))
      tap(205, 200)
      await user.click(button('Mover a la derecha'))
      await act(async () => first.resolve([triangle(hold.shape)]))
      expect(screen.getByRole('status')).toHaveTextContent('No hay contornos nuevos')
      await user.click(button('Deshacer')) // solo queda el movimiento
      expect(button('Deshacer')).toBeDisabled()
      expect(button('Guardar')).toBeDisabled()
    })

    test('si falla un panel conserva lo ya calculado y avisa', async () => {
      const user = userEvent.setup()
      mocks.contourHolds
        .mockImplementationOnce(async (_image: Blob, shapes: HoldShape[]) => shapes.map(triangle))
        .mockRejectedValueOnce(new Error('sin memoria'))
      setup(undefined, wall)
      await user.click(button('Ajustar contornos'))
      expect(await screen.findByRole('alert')).toHaveTextContent('No se han podido ajustar todos los contornos')
      expect(button('Guardar (1 cambio)')).toBeEnabled()
    })

    test('si el ajuste falla, el aviso de esperar desaparece', async () => {
      const user = userEvent.setup()
      let fail!: (e: Error) => void
      mocks.contourHolds.mockReturnValueOnce(new Promise((_resolve, reject) => { fail = reject }))
      const { tap } = setup(undefined, wall)
      await user.click(button('Ajustar contornos'))
      tap(800, 800)
      expect(screen.getByRole('status')).toHaveTextContent('Espera a que termine el contorno anterior')
      await act(async () => fail(new Error('sin memoria')))
      expect(screen.queryByRole('status')).not.toBeInTheDocument()
    })

    test('al cerrar no sigue con los demás paneles', async () => {
      const user = userEvent.setup()
      const first = deferred<HoldShape[]>()
      mocks.contourHolds.mockReturnValueOnce(first.promise)
      const { unmount, onSave } = setup(undefined, wall)
      await user.click(button('Ajustar contornos'))
      unmount()
      await act(async () => first.resolve([triangle(hold.shape)]))
      expect(mocks.contourHolds).toHaveBeenCalledTimes(1)
      expect(onSave).not.toHaveBeenCalled()
    })
  })
})

test('la presa seleccionada se mueve arrastrándola, y un arrastre se deshace de una vez', async () => {
  const user = userEvent.setup()
  const { tap, onSave, container } = setup()
  tap(200, 200)
  const svg = container.querySelector('svg.wall-svg')!
  const handle = () => container.querySelector('[data-drag]')!
  const drag = () => {
    fireEvent.pointerDown(handle(), { clientX: 200, clientY: 200, pointerId: 1 })
    fireEvent.pointerMove(svg, { clientX: 230, clientY: 215, pointerId: 1 })
    fireEvent.pointerMove(svg, { clientX: 260, clientY: 230, pointerId: 1 })
    fireEvent.pointerUp(svg, { clientX: 260, clientY: 230, pointerId: 1 })
  }
  drag()
  await user.click(screen.getByRole('button', { name: 'Deshacer' }))
  expect(screen.getByRole('button', { name: /^Guardar/ })).toBeDisabled()
  drag()
  await user.click(screen.getByRole('button', { name: /^Guardar/ }))
  const changes = onSave.mock.calls[0]![0] as unknown as { updated: Hold[] }
  expect(changes.updated[0]!.shape).toMatchObject({ cx: 260, cy: 230 })
})

test('dibujar a mano añade una presa aunque caiga encima de otra', async () => {
  const user = userEvent.setup()
  const { tap, onSave } = setup()
  await user.click(screen.getByRole('button', { name: 'Dibujar a mano' }))
  tap(195, 195)
  tap(205, 195)
  expect(screen.getByRole('button', { name: 'Terminar presa' })).toBeDisabled()
  tap(200, 205)
  await user.click(screen.getByRole('button', { name: 'Terminar presa' }))
  await user.click(screen.getByRole('button', { name: /^Guardar/ }))
  const changes = onSave.mock.calls[0]![0] as unknown as { created: Hold[]; updated: Hold[] }
  expect(changes.updated).toHaveLength(0)
  expect(changes.created[0]!.shape).toEqual({ type: 'polygon', points: [{ x: 195, y: 195 }, { x: 205, y: 195 }, { x: 200, y: 205 }] })
})

test('el trazo a mano es fino y sin la letra T de top', async () => {
  const user = userEvent.setup()
  const { tap, container } = setup()
  await user.click(screen.getByRole('button', { name: 'Dibujar a mano' }))
  tap(195, 195)
  tap(205, 195)
  const line = container.querySelector('[data-role="hand"] [mask] polygon:not([data-halo])')!
  expect(line.getAttribute('stroke-width')).toBe('1.5')
  expect(container.querySelector('[data-badge]')).toBeNull()
})

test('el muro es lo principal: sin textos de ayuda fijos; la ayuda sale al pedirla y los mandos solo con una presa', async () => {
  const user = userEvent.setup()
  const { container } = setup()
  expect(screen.queryByText(/Toca/)).not.toBeInTheDocument()
  expect(container.querySelector('.hold-controls')).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Ayuda' }))
  expect(screen.getByRole('dialog', { name: 'Cómo corregir las presas' })).toHaveTextContent('Mantén el dedo para ver la lupa')
  await user.click(screen.getByRole('button', { name: 'Entendido' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

describe('Sugerir presas', () => {
  const candidate = (cx: number, cy: number): HoldShape => ({ type: 'ellipse', cx, cy, rx: 150, ry: 150, rot: 0 })
  const found = (...candidates: HoldShape[]) => ({ shapes: [], candidates, ms: 0, provider: 'wasm', inputSize: 1 })

  /** Pide sugerencias y espera a que salgan */
  async function suggest(user: ReturnType<typeof userEvent.setup>, ...candidates: HoldShape[]) {
    mocks.detectHolds.mockResolvedValueOnce(found(...candidates))
    const utils = setup()
    await user.click(button('Sugerir presas'))
    await screen.findByText(/\d sugerencia/)
    return utils
  }

  test('las enseña sin calcular contornos y con el detector ya liberado (en un iPhone los dos modelos a la vez cierran la pestaña)', async () => {
    const { container } = await suggest(userEvent.setup(), candidate(600, 600))
    expect(container.querySelectorAll('[data-ghost]')).toHaveLength(1)
    expect(mocks.releaseDetector).toHaveBeenCalled()
    expect(mocks.contourHolds).not.toHaveBeenCalled()
  })

  test('propone las dudosas sin añadirlas ni crear cambios', async () => {
    const user = userEvent.setup()
    mocks.detectHolds.mockResolvedValueOnce(found(candidate(600, 600)))
    setup()
    await user.click(button('Sugerir presas'))
    expect(await screen.findByText('1 sugerencia (punteadas). Toca una para añadirla.')).toBeInTheDocument()
    expect(screen.getByText('1 presa')).toBeInTheDocument()
    expect(button('Guardar')).toBeDisabled()
  })

  test('al tocar una sugerencia pasa a ser una presa más y se calcula solo su contorno', async () => {
    const user = userEvent.setup()
    const { tap, onSave } = await suggest(user, candidate(600, 600), candidate(600, 200))
    tap(600, 598)
    expect(await screen.findByText('2 presas')).toBeInTheDocument()
    expect(button('Descartar sugerencias (1)')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByText(/Calculando/)).toBeNull())
    expect(mocks.contourHolds.mock.calls.map((c) => c[1])).toEqual([[candidate(600, 600)]])
    await user.click(button('Guardar (1 cambio)'))
    const created = (onSave.mock.calls[0]![0] as { created: Hold[] }).created
    expect(created).toHaveLength(1)
    expect(created[0]!.shape).toEqual(triangle(candidate(600, 600)))
    expect(created[0]!.id).not.toMatch(/^sug:/)
  })

  test('se pueden tocar varias seguidas sin esperar; mientras tanto no se vuelve a detectar', async () => {
    const user = userEvent.setup()
    const { tap } = await suggest(user, candidate(600, 600), candidate(600, 200))
    const wait = deferred<HoldShape[]>()
    mocks.contourHolds.mockReturnValueOnce(wait.promise)
    tap(600, 598)
    tap(600, 198)
    expect(await screen.findByText('3 presas')).toBeInTheDocument()
    expect(button('Sugerir presas')).toBeDisabled()
    await act(async () => wait.resolve([POLYGON]))
    await waitFor(() => expect(button('Sugerir presas')).toBeEnabled())
  })

  test('la foto del panel se baja una vez: detectar y cada contorno usan la misma', async () => {
    const user = userEvent.setup()
    const { tap } = await suggest(user, candidate(600, 600), candidate(600, 200))
    tap(600, 598)
    tap(600, 198)
    await waitFor(() => expect(mocks.contourHolds).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.queryByText(/Calculando/)).toBeNull())
    const [first, second] = mocks.contourHolds.mock.calls.map((c) => c[0])
    expect(second).toBe(first)
    expect(vi.mocked(fetch).mock.calls.map((c) => c[0]).sort()).toEqual(['blob:p1', 'blob:p2'])
  })

  test('«Deshacer» quita la presa entera de una vez, y el contorno no la devuelve', async () => {
    const user = userEvent.setup()
    const { tap } = await suggest(user, candidate(600, 600))
    tap(600, 598)
    await waitFor(() => expect(screen.queryByText(/Calculando/)).toBeNull())
    await user.click(button('Deshacer'))
    expect(screen.getByText('1 presa')).toBeInTheDocument()
    expect(button('Guardar')).toBeDisabled()
  })

  test('deshacer un cambio posterior conserva el contorno calculado', async () => {
    const user = userEvent.setup()
    const { tap, onSave } = await suggest(user, candidate(600, 600))
    const wait = deferred<HoldShape[]>()
    mocks.contourHolds.mockReturnValueOnce(wait.promise)
    tap(600, 598)
    await screen.findByText('2 presas')
    await user.click(screen.getByRole('checkbox', { name: 'Es un volumen' }))
    await act(async () => wait.resolve([POLYGON]))
    await user.click(button('Deshacer'))
    await user.click(button('Guardar (1 cambio)'))
    expect((onSave.mock.calls[0]![0] as { created: Hold[] }).created[0]).toMatchObject({ kind: 'hold', shape: POLYGON })
  })

  test('si no sale contorno, la presa se queda como óvalo y se avisa', async () => {
    const user = userEvent.setup()
    mocks.contourHolds.mockRejectedValueOnce(new Error('sin memoria'))
    const { tap } = await suggest(user, candidate(600, 600))
    tap(600, 598)
    expect(await screen.findByText(/No se ha podido calcular el contorno/)).toBeInTheDocument()
    expect(screen.getByText('2 presas')).toBeInTheDocument()
  })

  test('«Descartar sugerencias» las quita sin dejar rastro', async () => {
    const user = userEvent.setup()
    mocks.detectHolds.mockResolvedValueOnce(found(candidate(600, 600)))
    setup()
    await user.click(button('Sugerir presas'))
    await user.click(await screen.findByRole('button', { name: 'Descartar sugerencias (1)' }))
    expect(screen.queryByRole('button', { name: /Descartar sugerencias/ })).toBeNull()
    expect(screen.getByText('1 presa')).toBeInTheDocument()
    expect(button('Guardar')).toBeDisabled()
  })

  test('no sugiere lo que ya tiene una presa encima', async () => {
    const user = userEvent.setup()
    mocks.detectHolds.mockResolvedValueOnce(found(candidate(200, 200)))
    setup()
    await user.click(button('Sugerir presas'))
    expect(await screen.findByText('No hay sugerencias nuevas')).toBeInTheDocument()
  })
})

describe('«Revisar dudosas»', () => {
  const doubt = (cx: number, cy: number): HoldShape => ({ type: 'ellipse', cx, cy, rx: 30, ry: 30, rot: 0 })
  const h2: Hold = { ...hold, id: 'h2', shape: { type: 'polygon', points: [{ x: 580, y: 580 }, { x: 620, y: 580 }, { x: 600, y: 630 }] } }
  const h3: Hold = { ...hold, id: 'h3', shape: { ...hold.shape, cx: 800, cy: 200 } as HoldShape }
  const wall = { ...data, holds: [hold, h2, h3] }

  /** El detector duda de esas formas en el primer panel */
  async function review(...doubtful: HoldShape[]) {
    const user = userEvent.setup()
    mocks.detectHolds.mockResolvedValueOnce({ shapes: [], candidates: [], doubtful, ms: 0, provider: 'wasm', inputSize: 1 })
    const utils = setup(undefined, wall)
    await user.click(button('Revisar dudosas'))
    await waitFor(() => expect(button('Revisar dudosas')).toBeEnabled())
    return { user, ...utils }
  }
  const marked = (c: HTMLElement) => [...c.querySelectorAll('.wall-svg [data-hold]')].map((e) => e.getAttribute('data-hold'))

  test('las enseña de una en una: «Sí» la deja, «No, borrar» la quita, y no guarda solo', async () => {
    const { user, container, onSave } = await review(doubt(600, 600), doubt(205, 200))
    expect(mocks.releaseDetector).toHaveBeenCalled()
    expect(screen.getByText('Dudosa 1 de 2 · Frontal')).toBeInTheDocument()
    expect(marked(container)).toEqual(['h2'])
    await user.click(button('Sí'))
    expect(screen.getByText('Dudosa 2 de 2 · Frontal')).toBeInTheDocument()
    expect(marked(container)).toEqual(['h1'])
    await user.click(button('No, borrar'))
    expect(screen.queryByText(/Dudosa \d/)).toBeNull()
    expect(screen.getByText('Dudosas revisadas: 1 borrada. Pulsa "Guardar".')).toBeInTheDocument()
    expect(onSave).not.toHaveBeenCalled()
    await user.click(button('Guardar (1 cambio)'))
    expect(onSave.mock.calls[0]![0]).toMatchObject({ created: [], updated: [], deleted: ['h1'] })
  })

  test('«Deshacer» devuelve la borrada sin perder el sitio de la revisión', async () => {
    const { user } = await review(doubt(600, 600), doubt(200, 200))
    await user.click(button('No, borrar'))
    expect(screen.getByText('2 presas')).toBeInTheDocument()
    await user.click(button('Deshacer'))
    expect(screen.getByText('3 presas')).toBeInTheDocument()
    expect(screen.getByText('Dudosa 2 de 2 · Frontal')).toBeInTheDocument()
  })

  test('solo pregunta por las que siguen marcadas, y por cada una una vez', async () => {
    await review(doubt(400, 800), doubt(200, 200), doubt(195, 200))
    expect(screen.getByText('Dudosa 1 de 1 · Frontal')).toBeInTheDocument()
  })

  test('si no hay ninguna, lo dice', async () => {
    await review(doubt(400, 800))
    expect(screen.getByText('No hay presas dudosas que revisar')).toBeInTheDocument()
  })

  test('mientras revisa, tocar el muro no añade ni selecciona; «Terminar» lo deja como estaba', async () => {
    const { user, tap } = await review(doubt(600, 600))
    tap(400, 800)
    tap(205, 200)
    expect(screen.getByText('3 presas')).toBeInTheDocument()
    expect(screen.queryByText(/Presa seleccionada/)).toBeNull()
    await user.click(button('Terminar'))
    expect(screen.queryByText(/Dudosa \d/)).toBeNull()
    tap(205, 200)
    expect(screen.getByText(/Presa seleccionada/)).toBeInTheDocument()
  })

  test('si una de las borradas está en un bloque, vuelve sola y lo demás se puede guardar', async () => {
    const { user, onSave } = await review(doubt(600, 600), doubt(200, 200))
    await user.click(button('No, borrar'))
    await user.click(button('No, borrar'))
    onSave.mockRejectedValueOnce(Object.assign(new Error('en uso'), { holdIds: ['h2'] }))
    await user.click(button('Guardar (2 cambios)'))
    expect(await screen.findByRole('alert')).toHaveTextContent('1 presa borrada se usa en algún bloque y vuelve a estar marcada. Pulsa "Guardar" para lo demás.')
    expect(screen.getByText('2 presas')).toBeInTheDocument()
    await user.click(button('Guardar (1 cambio)'))
    expect(onSave.mock.calls[1]![0]).toMatchObject({ created: [], updated: [], deleted: ['h1'] })
    expect(await screen.findByText('Guardado')).toBeInTheDocument()
  })

  test('si el detector falla lo dice, y no deja nada a medias', async () => {
    const user = userEvent.setup()
    mocks.detectHolds.mockRejectedValueOnce(new Error('sin memoria'))
    setup()
    await user.click(button('Revisar dudosas'))
    expect(await screen.findByText('No se han podido buscar todas las dudosas (sin memoria)')).toBeInTheDocument()
    expect(button('Revisar dudosas')).toBeEnabled()
  })
})

test('editar el contorno: tocar añade un punto, se arrastra y se quita, y se guarda', async () => {
  const square: Hold = { id: 'h1', panelId: 'p1', kind: 'hold', shape: { type: 'polygon', points: [{ x: 180, y: 180 }, { x: 220, y: 180 }, { x: 220, y: 220 }, { x: 180, y: 220 }] } }
  const onSave = vi.fn(async (_changes: unknown) => {})
  const { tap, container } = setup(onSave, { ...data, holds: [square] })
  fireEvent.click(button('Añadir presas'))
  tap(200, 200)
  fireEvent.click(button('Editar contorno'))
  expect(container.querySelectorAll('[data-point]')).toHaveLength(4)
  // Un toque fuera, junto al lado derecho: nuevo punto ahí, no una presa nueva
  tap(240, 200)
  expect(container.querySelectorAll('[data-point]')).toHaveLength(5)
  expect(screen.getByText('1 presa')).toBeInTheDocument()
  // Arrastrar el punto nuevo (ya elegido) 10 unidades a la derecha
  const svg = container.querySelector('svg.wall-svg')!
  fireEvent.pointerDown(container.querySelector('[data-point="2"]')!, { clientX: 240, clientY: 200 })
  fireEvent.pointerMove(svg, { clientX: 250, clientY: 200 })
  fireEvent.pointerUp(svg, { clientX: 250, clientY: 200 })
  fireEvent.click(button('Quitar punto'))
  expect(container.querySelectorAll('[data-point]')).toHaveLength(4)
  fireEvent.click(button('Deshacer'))
  fireEvent.click(button('Listo'))
  fireEvent.click(button(/Guardar/))
  await vi.waitFor(() => expect(onSave).toHaveBeenCalled())
  const changes = onSave.mock.calls[0]![0] as { updated: Hold[] }
  expect(changes.updated[0]!.shape).toEqual({ type: 'polygon', points: [{ x: 180, y: 180 }, { x: 220, y: 180 }, { x: 250, y: 200 }, { x: 220, y: 220 }, { x: 180, y: 220 }] })
})

test('con el dedo, un doble toque acerca sin añadir nada y «Ver todo» vuelve a la pared entera', async () => {
  const user = userEvent.setup()
  const { container } = setup()
  const svg = container.querySelector('svg.wall-svg')!
  const touch = { clientX: 700, clientY: 700, pointerId: 1, pointerType: 'touch', isPrimary: true }
  for (let i = 0; i < 2; i++) {
    fireEvent.pointerDown(svg, touch)
    fireEvent.pointerUp(svg, touch)
    liftFinger(svg)
  }
  const whole = await screen.findByRole('button', { name: 'Ver todo' })
  await act(() => new Promise((r) => setTimeout(r, 400)))
  expect(screen.getByText('1 presa')).toBeInTheDocument()
  await user.click(whole)
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Ver todo' })).not.toBeInTheDocument())
})
