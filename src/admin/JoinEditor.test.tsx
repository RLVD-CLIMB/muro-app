import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Panel } from '../data/walls.ts'
import { JoinEditor, type JoinChange } from './JoinEditor.tsx'

const panel = (id: string, position: number, offset_x: number): Panel => ({
  id, version_id: 'v', position, name: id.toUpperCase(), angle_deg: 0, image_path: 'x', width_px: 100, height_px: 200,
  grid_cols: 1, grid_rows: 1, px_per_step: 100, outline: [], offset_x, offset_y: 0,
})

test('unir y separar dos caras ya guardadas', async () => {
  const user = userEvent.setup()
  const onSave = vi.fn<(c: JoinChange[]) => void>()
  render(<JoinEditor panels={[panel('a', 1, 0), panel('b', 2, 500)]} imageUrl={(p) => p.id} onSave={onSave} onCancel={vi.fn()} />)
  expect(screen.getByRole('button', { name: 'Guardar unión' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Separadas' })).toHaveAttribute('aria-pressed', 'true')

  await user.click(screen.getByRole('button', { name: 'Unidas' }))
  // Sin propuesta: se marcan las dos alturas en cada foto
  expect(document.querySelectorAll('[data-point]')).toHaveLength(0)
  for (const svg of document.querySelectorAll<SVGSVGElement>('.seam-pickers svg.wall-svg')) {
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 200, right: 100, bottom: 200, x: 0, y: 0, toJSON: () => ({}) })
    for (const y of [40, 160]) {
      fireEvent.pointerDown(svg, { clientX: 50, clientY: y })
      fireEvent.pointerUp(svg, { clientX: 50, clientY: y })
    }
  }
  await user.click(screen.getByRole('button', { name: 'Guardar unión' }))
  expect(onSave.mock.calls[0]![0]![1]).toMatchObject({ id: 'b', joint: { prev: [{ x: 50, y: 40 }, { x: 50, y: 160 }] }, offsetX: 100 })

  await user.click(screen.getByRole('button', { name: 'Separadas' }))
  await user.click(screen.getByRole('button', { name: 'Guardar unión' }))
  expect(onSave.mock.calls[1]![0]![1]).toMatchObject({ id: 'b', joint: null, offsetX: 140 })
})
