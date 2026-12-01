import { MemoryRouter } from 'react-router'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Panel } from '../data/walls.ts'
import { LayoutEditor, NUDGE_UNITS, editorFrame } from './LayoutEditor.tsx'

const panel = (over: Partial<Panel>): Panel => ({
  id: 'p', version_id: 'v', position: 1, name: 'P', angle_deg: 0, image_path: 'x',
  width_px: 600, height_px: 720, grid_cols: 6, grid_rows: 7, px_per_step: 100,
  outline: [{ x: 0, y: 0 }, { x: 600, y: 0 }, { x: 600, y: 720 }, { x: 0, y: 720 }],
  offset_x: 0, offset_y: 0, ...over,
})
const panels = [
  panel({ id: 'a', name: 'Frontal', position: 1 }),
  panel({ id: 'b', name: 'Derecha', position: 2, width_px: 480, height_px: 660, offset_x: 0, offset_y: 0,
    outline: [{ x: 0, y: 0 }, { x: 480, y: 0 }, { x: 480, y: 660 }, { x: 0, y: 660 }] }),
]

function setup() {
  const onSave = vi.fn()
  const utils = render(<LayoutEditor panels={panels} imageUrl={(p) => `blob:${p.id}`} onSave={onSave} onCancel={vi.fn()} />, { wrapper: MemoryRouter })
  const svg = utils.container.querySelector('svg')!
  const frame = editorFrame(panels)
  // Dibujado a 1 px por unidad de muro
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: frame.w, height: frame.h, right: frame.w, bottom: frame.h, x: 0, y: 0, toJSON: () => ({}) })
  const panelEl = (id: string) => utils.container.querySelector(`[data-panel="${id}"]`)!
  return { ...utils, onSave, svg, panelEl }
}

describe('LayoutEditor', () => {
  test('tocar un panel lo selecciona', async () => {
    const { panelEl } = setup()
    fireEvent.pointerDown(panelEl('b'), { clientX: 10, clientY: 10 })
    fireEvent.pointerUp(panelEl('b'), { clientX: 10, clientY: 10 })
    expect(await screen.findByText('Moviendo: Derecha')).toBeInTheDocument()
  })

  test('las flechas mueven el panel seleccionado poco a poco', async () => {
    const user = userEvent.setup()
    const { panelEl, onSave } = setup()
    fireEvent.pointerDown(panelEl('b'), { clientX: 10, clientY: 10 })
    fireEvent.pointerUp(panelEl('b'), { clientX: 10, clientY: 10 })
    await user.click(screen.getByRole('button', { name: 'Mover a la derecha' }))
    await user.click(screen.getByRole('button', { name: 'Mover a la derecha' }))
    await user.click(screen.getByRole('button', { name: 'Mover arriba' }))
    await user.click(screen.getByRole('button', { name: 'Guardar posición' }))
    expect(onSave).toHaveBeenCalledWith({
      a: { offsetX: 0, offsetY: 0 },
      b: { offsetX: 2 * NUDGE_UNITS, offsetY: -NUDGE_UNITS },
    })
  })

  test('arrastrar el panel seleccionado lo mueve', async () => {
    const user = userEvent.setup()
    const { panelEl, svg, onSave } = setup()
    fireEvent.pointerDown(panelEl('b'), { clientX: 10, clientY: 10 })
    fireEvent.pointerUp(panelEl('b'), { clientX: 10, clientY: 10 })
    fireEvent.pointerDown(panelEl('b'), { clientX: 100, clientY: 100 })
    fireEvent.pointerMove(svg, { clientX: 400, clientY: 160 })
    fireEvent.pointerUp(svg, { clientX: 400, clientY: 160 })
    await user.click(screen.getByRole('button', { name: 'Guardar posición' }))
    expect(onSave.mock.calls[0]![0].b).toEqual({ offsetX: 300, offsetY: 60 })
  })

  test('colocar automáticamente pone los paneles en fila alineados por abajo', async () => {
    const user = userEvent.setup()
    const { onSave } = setup()
    await user.click(screen.getByRole('button', { name: 'Colocar automáticamente' }))
    await user.click(screen.getByRole('button', { name: 'Guardar posición' }))
    expect(onSave).toHaveBeenCalledWith({ a: { offsetX: 0, offsetY: 0 }, b: { offsetX: 600, offsetY: 60 } })
  })

  test('sin seleccionar no hay flechas', () => {
    setup()
    expect(screen.queryByRole('button', { name: 'Mover a la derecha' })).not.toBeInTheDocument()
    expect(screen.getByText(/Toca un panel/)).toBeInTheDocument()
  })
})

test('el panel elegido se puede girar sobre su centro y se guarda el giro', () => {
  const { panelEl, onSave } = setup()
  fireEvent.pointerDown(panelEl('b'), { clientX: 10, clientY: 10 })
  fireEvent.pointerUp(panelEl('b'), { clientX: 10, clientY: 10 })
  fireEvent.change(screen.getByLabelText(/Girar/), { target: { value: '10' } })
  expect(panelEl('b').getAttribute('transform')).toContain('rotate(10)')
  fireEvent.click(screen.getByRole('button', { name: 'Guardar posición' }))
  expect(onSave.mock.calls[0]![0].b.rotation).toBe(10)
})
