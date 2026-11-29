import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Hold, Panel, WallData } from '../data/walls.ts'
import { DEFAULT_HOLD_RADIUS } from './holdEdits.ts'
import { HoldEditor } from './HoldEditor.tsx'

const panel = (over: Partial<Panel>): Panel => ({
  id: 'p1', version_id: 'v', position: 1, name: 'Frontal', angle_deg: 0, image_path: 'x',
  width_px: 1000, height_px: 1000, grid_cols: 10, grid_rows: 10, px_per_step: 100,
  outline: [{ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 1000, y: 1000 }, { x: 0, y: 1000 }],
  offset_x: 0, offset_y: 0, ...over,
})
const hold: Hold = { id: 'h1', panelId: 'p1', kind: 'hold', shape: { type: 'ellipse', cx: 200, cy: 200, rx: 20, ry: 20, rot: 0 } }
const data: WallData = {
  version: { id: 'v', name: 'Mayo', created_at: '', published_at: null, is_active: false },
  panels: [panel({}), panel({ id: 'p2', name: 'Derecha', offset_x: 1000, px_per_step: 50, width_px: 500, height_px: 500,
    // Contorno triangular: la esquina inferior derecha de su foto queda fuera del panel
    outline: [{ x: 0, y: 0 }, { x: 500, y: 0 }, { x: 0, y: 500 }] })],
  holds: [hold],
}

function setup(onSave = vi.fn(async (_changes: unknown) => {})) {
  const utils = render(<HoldEditor data={data} imageUrl={() => 'blob:x'} onSave={onSave} onClose={vi.fn()} />)
  const svg = utils.container.querySelector('svg.wall-svg') as SVGSVGElement
  // Muro de 2000×1000 unidades dibujado a 1 px por unidad
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 2000, height: 1000, right: 2000, bottom: 1000, x: 0, y: 0, toJSON: () => ({}) })
  const tap = (x: number, y: number) => {
    fireEvent.pointerDown(svg, { clientX: x, clientY: y })
    fireEvent.pointerUp(svg, { clientX: x, clientY: y })
  }
  return { ...utils, onSave, tap }
}

describe('HoldEditor', () => {
  test('cuenta las presas', () => {
    setup()
    expect(screen.getByText('1 presa')).toBeInTheDocument()
  })

  test('en modo añadir, tocar en un panel crea una presa ahí y la selecciona', async () => {
    const user = userEvent.setup()
    const { tap, onSave } = setup()
    tap(1300, 400) // panel p2, escala 2 → (150, 200) en su foto
    expect(screen.getByText('2 presas')).toBeInTheDocument()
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
    const { tap } = setup()
    expect(screen.getByRole('button', { name: /Guardar/ })).toBeDisabled()
    tap(600, 600)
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
})
