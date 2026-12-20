import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { PublishedWall } from '../data/wallsApi.ts'

vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => ({ profile: { id: 'u1' } }) }))
const { FilterPanel } = await import('./FilterPanel.tsx')

const walls = [{ id: 'v1', name: 'Noviembre', is_active: true }, { id: 'v0', name: 'Marzo', is_active: false }] as PublishedWall[]
const props = { filter: { sort: 'newest' as const }, onClear: () => {}, walls, selected: [walls[0]!], problems: [] }

test('Repeticiones, Autor y Hechos usan el mismo menú flotante que Pared; elegir cierra el menú', async () => {
  const user = userEvent.setup()
  const onChange = vi.fn()
  render(<FilterPanel {...props} onChange={onChange} onWalls={() => {}} />)
  expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
  const reps = screen.getByRole('group', { name: 'Repeticiones' })
  await user.click(within(reps).getByRole('button', { name: 'Cualquiera' }))
  expect(screen.getByRole('button', { name: 'Cualquiera', pressed: true })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: '5 o más' }))
  expect(onChange).toHaveBeenCalledWith({ minRepeats: 5 })
  await vi.waitFor(() => expect(screen.queryByRole('button', { name: '5 o más' })).not.toBeInTheDocument())
  await user.click(within(screen.getByRole('group', { name: 'Hechos' })).getByRole('button', { name: 'Todos' }))
  await user.click(screen.getAllByRole('button', { name: 'Sin hacer' }).at(-1)!)
  expect(onChange).toHaveBeenCalledWith({ done: 'notMine' })
})

test('en Pared se marcan varias y el menú sigue abierto; la última no se desmarca', async () => {
  const user = userEvent.setup()
  const onWalls = vi.fn()
  render(<FilterPanel {...props} onChange={() => {}} onWalls={onWalls} />)
  const group = screen.getByRole('group', { name: 'Montaje' })
  await user.click(within(group).getByRole('button', { name: 'Actual' }))
  await user.click(screen.getByRole('button', { name: 'Marzo' }))
  expect(onWalls).toHaveBeenCalledWith(['v1', 'v0'])
  expect(screen.getByRole('button', { name: 'Marzo' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Actual', pressed: true }))
  expect(onWalls).toHaveBeenCalledTimes(1)
})
