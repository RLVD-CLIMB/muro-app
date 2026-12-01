import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import type { GroupClimb } from '../lib/community.ts'

const api = vi.hoisted(() => ({
  listClimbs: vi.fn(), listMySets: vi.fn(async () => [] as string[]), savePreferences: vi.fn(async (..._a: unknown[]) => {}),
}))
vi.mock('../data/community.ts', () => api)
const auth = vi.hoisted(() => ({ profile: {} as Record<string, unknown>, refreshProfile: vi.fn(async () => {}) }))
vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => auth }))

const { CommunityPage } = await import('./CommunityPage.tsx')

const c = (userId: string, name: string, problemId: string, climbedOn: string, grade: number): GroupClimb => ({
  userId, name, hidden: false, problemId, climbedOn, createdAt: `${climbedOn}T10:00:00Z`, grade, setterId: 's', noSharing: false,
})
const climbs = [c('u1', 'Yo', 'a', '2026-03-02', 4), c('u1', 'Yo', 'b', '2026-03-03', 5), c('u2', 'Pau', 'c', '2026-03-04', 12)]
const renderPage = () => render(<MemoryRouter><CommunityPage today="2026-03-10" /></MemoryRouter>)
const names = (list: string) => within(screen.getByRole('list', { name: list })).getAllByRole('listitem').map((li) => li.querySelector('strong')!.textContent)

beforeEach(() => {
  vi.clearAllMocks()
  auth.profile = { id: 'u1', display_name: 'Yo', hide_ranking: false, challenges: {} }
  api.listClimbs.mockImplementation(async (f: { userId?: string }) => (f.userId ? climbs.filter((x) => x.userId === f.userId) : climbs))
})

test('dos listas del mes en curso, y se pueden ver meses anteriores', async () => {
  const user = userEvent.setup()
  renderPage()
  await screen.findByRole('list', { name: 'Más bloques' })
  expect(api.listClimbs).toHaveBeenCalledWith({ from: '2026-03-01', to: '2026-03-31' })
  expect(names('Más bloques')).toEqual(['Yo', 'Pau'])
  expect(names('Grado más duro')).toEqual(['Pau', 'Yo'])
  expect(screen.getByRole('button', { name: 'Mes siguiente' })).toBeDisabled()
  await user.click(screen.getByRole('button', { name: 'Mes anterior' }))
  expect(api.listClimbs).toHaveBeenCalledWith({ from: '2026-02-01', to: '2026-02-28' })
})

test('ocultarse quita del ranking y lo guarda', async () => {
  const user = userEvent.setup()
  renderPage()
  await screen.findByRole('list', { name: 'Más bloques' })
  await user.click(screen.getByRole('switch', { name: 'No salir en el ranking' }))
  expect(api.savePreferences).toHaveBeenCalledWith('u1', { hide_ranking: true })
  expect(await screen.findByRole('list', { name: 'Más bloques' })).toBeInTheDocument()
  expect(names('Más bloques')).toEqual(['Pau'])
})

test('cada reto se activa por separado, propone cifra, enseña el avance y la insignia', async () => {
  const user = userEvent.setup()
  renderPage()
  const week = await screen.findByRole('listitem', { name: 'Reto semanal' })
  for (const p of ['semanal', 'mensual', 'trimestral', 'semestral', 'anual']) {
    expect(screen.getByRole('switch', { name: `Reto ${p}` })).toHaveAttribute('aria-checked', 'false')
  }
  await user.click(screen.getByRole('switch', { name: 'Reto mensual' }))
  expect(api.savePreferences).toHaveBeenLastCalledWith('u1', { challenges: { month: { metric: 'bloques', target: 10 } } })
  const month = screen.getByRole('listitem', { name: 'Reto mensual' })
  expect(await within(month).findByText('2 de 10 bloques')).toBeInTheDocument()
  const target = within(month).getByLabelText('Objetivo')
  await user.clear(target)
  await user.type(target, '2')
  expect(within(month).getByText('Conseguido')).toBeInTheDocument()
  expect(within(week).queryByText('Conseguido')).not.toBeInTheDocument()
  expect(within(month).getByRole('option', { name: 'Semanas seguidas' })).toBeInTheDocument()
  expect(within(month).queryByRole('option', { name: 'Superar tu máximo' })).not.toBeInTheDocument()
  await user.click(screen.getByRole('switch', { name: 'Reto mensual' }))
  expect(api.savePreferences).toHaveBeenLastCalledWith('u1', { challenges: {} })
})

test('si no se puede guardar, vuelve atrás y lo dice', async () => {
  const user = userEvent.setup()
  api.savePreferences.mockRejectedValueOnce(new Error('x'))
  renderPage()
  await user.click(await screen.findByRole('switch', { name: 'Reto anual' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo guardar')
  expect(screen.getByRole('switch', { name: 'Reto anual' })).toHaveAttribute('aria-checked', 'false')
})
