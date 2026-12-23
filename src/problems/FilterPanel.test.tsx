import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { PublishedWall } from '../data/wallsApi.ts'
import { localToday } from '../lib/today.ts'

vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => ({ profile: { id: 'u1' } }) }))
const listClimbs = vi.hoisted(() => vi.fn())
vi.mock('../data/community.ts', () => ({ listClimbs }))
beforeEach(() => { listClimbs.mockResolvedValue([]) })
const { FilterPanel } = await import('./FilterPanel.tsx')

const walls = [{ id: 'v1', name: 'Noviembre', is_active: true }, { id: 'v0', name: 'Marzo', is_active: false }] as PublishedWall[]
const props = { filter: { sort: 'newest' as const }, onClear: () => {}, count: 3, walls, selected: [walls[0]!], problems: [] }

test('Repeticiones usa el menú flotante y elegir lo cierra; Hechos se elige en su sitio, una sola vez', async () => {
  const user = userEvent.setup()
  const onChange = vi.fn()
  render(<FilterPanel {...props} onChange={onChange} onWalls={() => {}} />)
  expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
  const reps = screen.getByRole('group', { name: 'Repeticiones' })
  await user.click(within(reps).getByRole('button', { name: 'Da igual' }))
  expect(screen.getByRole('button', { name: 'Da igual', pressed: true })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: '5 veces o más' }))
  expect(onChange).toHaveBeenCalledWith({ minRepeats: 5 })
  await vi.waitFor(() => expect(screen.queryByRole('button', { name: '5 veces o más' })).not.toBeInTheDocument())
  await user.click(screen.getByRole('button', { name: 'Sin hacer' }))
  expect(onChange).toHaveBeenCalledWith({ done: 'notMine' })
})

test('en Pared se marcan varias y el menú sigue abierto; la última no se desmarca', async () => {
  const user = userEvent.setup()
  const onWalls = vi.fn()
  render(<FilterPanel {...props} onChange={() => {}} onWalls={onWalls} />)
  const group = screen.getByRole('group', { name: 'Montaje' })
  await user.click(within(group).getByRole('button', { name: 'Noviembre' }))
  await user.click(screen.getByRole('button', { name: 'Marzo' }))
  expect(onWalls).toHaveBeenCalledWith(['v1', 'v0'])
  expect(screen.getByRole('button', { name: 'Marzo' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Noviembre', pressed: true }))
  expect(onWalls).toHaveBeenCalledTimes(1)
})

test('los atajos salen del nivel de cada uno, y «Retos» abarca de +1 a +2', async () => {
  const user = userEvent.setup()
  const onChange = vi.fn()
  listClimbs.mockResolvedValue(['a', 'b', 'c', 'd', 'e'].map((problemId) => ({ userId: 'u1', problemId, climbedOn: localToday(), grade: 8 })))
  render(<FilterPanel {...props} onChange={onChange} onWalls={() => {}} />)
  await user.click(await screen.findByRole('button', { name: /^Retos \+1 \+2/ }))
  expect(onChange).toHaveBeenCalledWith({ gradeMin: 9, gradeMax: 10 })
  await user.click(screen.getByRole('button', { name: /^Mi nivel ±1/ }))
  expect(onChange).toHaveBeenCalledWith({ gradeMin: 7, gradeMax: 9 })
})

test('el autor se busca escribiendo, desde tres letras: no hay lista de personas', async () => {
  const user = userEvent.setup()
  const onChange = vi.fn()
  render(<FilterPanel {...props} onChange={onChange} onWalls={() => {}} />)
  await user.type(screen.getByRole('searchbox', { name: 'Autor' }), 'Ma')
  expect(onChange).toHaveBeenLastCalledWith({ setterText: undefined })
  await user.type(screen.getByRole('searchbox', { name: 'Autor' }), 'r')
  expect(onChange).toHaveBeenLastCalledWith({ setterText: 'Mar' })
})

test('Estrellas está dentro de «Más filtros»', () => {
  render(<FilterPanel {...props} onChange={() => {}} onWalls={() => {}} />)
  expect(screen.getByRole('group', { name: 'Estrellas' }).closest('details')).toBeInTheDocument()
  expect(screen.getByRole('group', { name: 'Hechos' }).closest('details')).toBeNull()
})
