import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import type { GroupClimb } from '../lib/community.ts'
import { menuOptions } from '../test/menu.ts'

const api = vi.hoisted(() => ({
  listClimbs: vi.fn(), listMySets: vi.fn(async () => [] as string[]), savePreferences: vi.fn(async (..._a: unknown[]) => {}),
}))
vi.mock('../data/community.ts', () => api)
vi.mock('../data/gradePoints.ts', () => ({ listGradePoints: vi.fn(async () => ({ 12: 50 })) }))
vi.mock('../data/wallsApi.ts', () => ({ listPublishedWalls: vi.fn(async () => []), panelImageUrl: () => 'blob:x' }))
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

test('el ranking del mes en curso, con podio y selector, y se pueden ver meses anteriores', async () => {
  const user = userEvent.setup()
  renderPage()
  await screen.findByRole('list', { name: 'Más bloques' })
  expect(api.listClimbs).toHaveBeenCalledWith({ from: '2026-03-01', to: '2026-03-31' })
  expect(screen.getByRole('heading', { level: 2, name: 'Ranking mensual' })).toBeInTheDocument()
  expect(names('Más bloques')).toEqual(['Yo', 'Pau'])
  await user.click(screen.getByRole('button', { name: 'Grado más duro' }))
  expect(names('Grado más duro')).toEqual(['Pau', 'Yo'])
  expect(screen.queryByRole('list', { name: 'Más bloques' })).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Más bloques' }))
  // Sin flechas: mes en curso, mes anterior u otro de una lista
  const group = screen.getByRole('group', { name: 'Mes del ranking' })
  expect(within(group).getByRole('button', { name: 'Marzo' })).toHaveAttribute('aria-pressed', 'true')
  await user.click(within(group).getByRole('button', { name: 'Febrero' }))
  expect(api.listClimbs).toHaveBeenCalledWith({ from: '2026-02-01', to: '2026-02-28' })
  expect(screen.getByRole('heading', { level: 2, name: 'Ranking mensual' })).toBeInTheDocument()
  expect(within(group).getByRole('button', { name: 'Febrero' })).toHaveAttribute('aria-pressed', 'true')
  await user.click(within(group).getByRole('button', { name: 'Otros meses' }))
  const meses = screen.getByRole('listbox', { name: 'Meses' })
  expect(within(meses).getAllByRole('option')).toHaveLength(12)
  await user.click(within(meses).getByRole('button', { name: 'Enero de 2026' }))
  expect(api.listClimbs).toHaveBeenCalledWith({ from: '2026-01-01', to: '2026-01-31' })
  expect(within(group).getByRole('button', { name: 'Enero' })).toHaveAttribute('aria-pressed', 'true')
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

test('Mis retos: solo los activos, y el + deja añadir uno; para quitarlo se toca y se desactiva', async () => {
  const user = userEvent.setup()
  renderPage()
  expect(await screen.findByText(/Todavía no tienes retos activos/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /^Reto / })).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Añadir reto' }))
  const add = screen.getByRole('dialog', { name: 'Añadir un reto' })
  expect(within(add).getAllByRole('button').map((b) => b.textContent)).toEqual(['Semanal', 'Mensual', 'Trimestral', 'Semestral', 'Anual'])
  await user.click(within(add).getByRole('button', { name: 'Mensual' }))
  expect(api.savePreferences).toHaveBeenLastCalledWith('u1', { challenges: { month: { metric: 'bloques', target: 10 } } })
  // Se abre su hoja para ajustarlo
  const sheet = screen.getByRole('dialog', { name: 'Reto mensual' })
  expect(await within(sheet).findByText('2 de 10 bloques')).toBeInTheDocument()
  const target = within(sheet).getByLabelText('Objetivo')
  await user.clear(target)
  await user.type(target, '2')
  expect(within(sheet).getByText('Conseguido')).toBeInTheDocument()
  const medir = (await menuOptions(user, 'Medir', sheet)).map((b) => b.textContent)
  expect(medir).toContain('Semanas seguidas')
  expect(medir).not.toContain('Superar tu máximo')
  await user.click(within(sheet).getByRole('button', { name: 'Listo' }))
  // Está en la pantalla; ya no sale en la lista del +
  expect(screen.getByRole('button', { name: /^Reto mensual/ })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Añadir reto' }))
  expect(within(screen.getByRole('dialog', { name: 'Añadir un reto' })).queryByRole('button', { name: 'Mensual' })).not.toBeInTheDocument()
  await user.keyboard('{Escape}')
  // Desactivarlo: tocarlo y apagar el interruptor
  await user.click(screen.getByRole('button', { name: /^Reto mensual/ }))
  await user.click(within(screen.getByRole('dialog', { name: 'Reto mensual' })).getByRole('switch', { name: 'Reto mensual' }))
  expect(api.savePreferences).toHaveBeenLastCalledWith('u1', { challenges: {} })
})

test('los retos activos miden lo mismo estén o no completados', async () => {
  auth.profile = { id: 'u1', display_name: 'Yo', hide_ranking: false, challenges: { week: { metric: 'bloques', target: 1 }, month: { metric: 'bloques', target: 100 } } }
  renderPage()
  expect(await screen.findByRole('button', { name: /^Reto semanal/ })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /^Reto mensual/ })).toBeInTheDocument()
  expect(screen.getAllByRole('button', { name: /^Reto / }).every((b) => b.className === 'ring-box')).toBe(true)
})

test('si no se puede guardar, vuelve atrás y lo dice', async () => {
  const user = userEvent.setup()
  api.savePreferences.mockRejectedValueOnce(new Error('x'))
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Añadir reto' }))
  await user.click(within(screen.getByRole('dialog', { name: 'Añadir un reto' })).getByRole('button', { name: 'Anual' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo guardar')
  expect(screen.queryByRole('button', { name: /^Reto anual/ })).not.toBeInTheDocument()
})

test('las secciones van en este orden: retos y ranking', async () => {
  renderPage()
  await screen.findByRole('list', { name: 'Más bloques' })
  expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Mis retos', 'Ranking mensual'])
})

test('las dos tablas llevan posición, nombre, bloques y grado, en ese orden', async () => {
  const user = userEvent.setup()
  renderPage()
  const row = async (list: string) => within(await screen.findByRole('list', { name: list })).getAllByRole('listitem')[0]!.children
  const texts = (cells: HTMLCollection) => [...cells].map((c) => c.textContent)
  expect(texts(await row('Más bloques'))).toEqual(['1', 'Yo', '2 bloques', '6A+'])
  await user.click(screen.getByRole('button', { name: 'Grado más duro' }))
  expect(texts(await row('Grado más duro'))).toEqual(['1', 'Pau', '1 bloque', '7B'])
})

test.each([['0'], ['-5'], ['abc']])('un objetivo raro (%j) no se guarda', async (value) => {
  const user = userEvent.setup()
  auth.profile = { id: 'u1', display_name: 'Yo', hide_ranking: false, challenges: { month: { metric: 'bloques', target: 10 } } }
  renderPage()
  await user.click(await screen.findByRole('button', { name: /^Reto mensual/ }))
  const target = within(screen.getByRole('dialog', { name: 'Reto mensual' })).getByLabelText('Objetivo')
  api.savePreferences.mockClear()
  await user.clear(target)
  await user.type(target, value)
  expect(api.savePreferences).not.toHaveBeenCalledWith('u1', { challenges: { month: expect.objectContaining({ target: expect.not.stringMatching(/./) }) } })
  for (const [, patch] of api.savePreferences.mock.calls as [string, { challenges: { month?: { target: number } } }][]) {
    expect(patch.challenges.month?.target ?? 10).toBeGreaterThanOrEqual(1)
  }
})

test('un objetivo enorme se queda en el máximo y un decimal se redondea hacia abajo', async () => {
  const user = userEvent.setup()
  auth.profile = { id: 'u1', display_name: 'Yo', hide_ranking: false, challenges: { month: { metric: 'bloques', target: 10 } } }
  renderPage()
  await user.click(await screen.findByRole('button', { name: /^Reto mensual/ }))
  const target = within(screen.getByRole('dialog', { name: 'Reto mensual' })).getByLabelText('Objetivo')
  await user.clear(target)
  await user.type(target, '999999999')
  expect(api.savePreferences).toHaveBeenLastCalledWith('u1', { challenges: { month: { metric: 'bloques', target: 100000 } } })
  await user.clear(target)
  await user.type(target, '2.7')
  expect(api.savePreferences).toHaveBeenLastCalledWith('u1', { challenges: { month: { metric: 'bloques', target: 2 } } })
})

test('tres apartados: Clasificación, Liga con los puntos del administrador y Actividad', async () => {
  const user = userEvent.setup()
  renderPage()
  await screen.findByRole('list', { name: 'Más bloques' })
  expect(screen.getByRole('tab', { name: 'Clasificación' })).toHaveAttribute('aria-selected', 'true')
  await user.click(screen.getByRole('tab', { name: 'Liga' }))
  const liga = await screen.findByRole('list', { name: 'Liga del mes' })
  expect(within(liga).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['1PAPau50 pts', '2YOYo22 pts'])
  expect(screen.queryByRole('list', { name: 'Más bloques' })).not.toBeInTheDocument()
  await user.click(screen.getByRole('tab', { name: 'Actividad' }))
  expect(await screen.findByRole('list', { name: 'Actividad del grupo' })).toHaveTextContent('Pau hizo un bloque')
})
