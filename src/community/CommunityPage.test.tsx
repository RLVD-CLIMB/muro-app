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
const walls = vi.hoisted(() => ({ list: [] as { id: string; site_id: string; is_active: boolean; name?: string; ends_on?: string }[] }))
vi.mock('../data/wallsApi.ts', () => ({ listPublishedWalls: vi.fn(async () => walls.list), panelImageUrl: () => 'blob:x', loadVersion: vi.fn(async () => null) }))
vi.mock('../data/problems.ts', () => ({ listProblems: vi.fn(async () => []) }))
const auth = vi.hoisted(() => ({ profile: {} as Record<string, unknown>, refreshProfile: vi.fn(async () => {}) }))
vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => auth }))
const basic = vi.hoisted(() => ({ value: true }))
vi.mock('../auth/useBasic.ts', () => ({ useBasic: () => basic.value }))

const { CommunityPage } = await import('./CommunityPage.tsx')

const c = (userId: string, name: string, problemId: string, climbedOn: string, grade: number): GroupClimb => ({
  userId, name, hidden: false, problemId, climbedOn, createdAt: `${climbedOn}T10:00:00Z`, grade, setterId: 's', noSharing: false,
})
const climbs = [c('u1', 'Yo', 'a', '2026-03-02', 4), c('u1', 'Yo', 'b', '2026-03-03', 5), c('u2', 'Pau', 'c', '2026-03-04', 12)]
const renderPage = () => render(<MemoryRouter><CommunityPage today="2026-03-10" /></MemoryRouter>)
const rows = () => within(screen.getByRole('list', { name: 'Ranking por puntos' })).getAllByRole('listitem').map((li) => li.textContent)
const table = async () => {
  await userEvent.click(await screen.findByRole('button', { name: /el ranking/i }))
  return screen.findByRole('list', { name: 'Ranking por puntos' })
}

beforeEach(() => {
  vi.clearAllMocks()
  basic.value = true
  auth.profile = { id: 'u1', display_name: 'Yo', hide_ranking: false, challenges: {} }
  api.listClimbs.mockImplementation(async (f: { userId?: string }) => (f.userId ? climbs.filter((x) => x.userId === f.userId) : climbs))
})

test('el ranking del mes por puntos, con lo de cada uno, y flechas para ver otros meses', async () => {
  const user = userEvent.setup()
  renderPage()
  await table()
  expect(api.listClimbs).toHaveBeenCalledWith({ from: '2026-03-01', to: '2026-03-31' })
  expect(rows()).toEqual(['1PAPau1 bloque · máx. 7B50pts', '2YOTú2 bloques · máx. 6A+22pts'])
  expect(screen.getByText(/^A 28 pts del 1\.º/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Mes siguiente' })).toBeDisabled()
  await user.click(screen.getByRole('button', { name: 'Mes anterior' }))
  expect(api.listClimbs).toHaveBeenCalledWith({ from: '2026-02-01', to: '2026-02-28' })
  expect(screen.getByText('Febrero 2026')).toBeInTheDocument()
})

test('quien no quiere salir no sale', async () => {
  auth.profile = { id: 'u1', display_name: 'Yo', hide_ranking: true, challenges: {} }
  renderPage()
  await table()
  expect(rows()).toEqual(['1PAPau1 bloque · máx. 7B50pts'])
})

test('con la cuenta gratuita no se sale: lo dice, y sigue viendo el ranking de los demás', async () => {
  basic.value = false
  renderPage()
  await table()
  expect(rows()).toEqual(['1PAPau1 bloque · máx. 7B50pts'])
  expect(screen.getByText('No sales en el ranking: para eso hace falta la Básica')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Ver mi suscripción' })).toHaveAttribute('href', '/perfil/cuenta')
  expect(within(screen.getByRole('list', { name: 'Actividad del grupo' })).queryByText(/^Yo ·/)).not.toBeInTheDocument()
})

test('con la cuenta gratuita y sin nadie a quien ver, no dice que nadie haya apuntado', async () => {
  basic.value = false
  api.listClimbs.mockResolvedValue([climbs[0]!])
  renderPage()
  expect(await screen.findByText(/Para salir en el ranking hace falta la Básica/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Ver mi suscripción' })).toBeInTheDocument()
  expect(await screen.findByRole('heading', { name: /reto/i })).toBeInTheDocument()
  expect(screen.queryByText(/Nadie ha apuntado/)).not.toBeInTheDocument()
})

test('en «Lo último» solo sale quien cuenta en Comunidad', async () => {
  api.listClimbs.mockImplementation(async (f: { userId?: string }) => (f.userId ? [] : [climbs[0]!, { ...climbs[2]!, hidden: true }]))
  renderPage()
  const feed = within(await screen.findByRole('list', { name: 'Actividad del grupo' }))
  expect(feed.getByText(/^Yo ·/)).toBeInTheDocument()
  expect(feed.queryByText(/^Pau ·/)).not.toBeInTheDocument()
})

test('solo cuentan los bloques del sitio actual', async () => {
  walls.list = [{ id: 'w1', site_id: 's1', is_active: true }]
  api.listClimbs.mockImplementation(async () => [{ ...climbs[0]!, versionId: 'w1' }, { ...climbs[2]!, versionId: 'otra' }])
  renderPage()
  await table()
  expect(rows()).toEqual(['1YOTú1 bloque · máx. 6A10pts'])
  walls.list = []
})

test('los puntos se explican en una hoja y salen los reyes y lo último', async () => {
  const user = userEvent.setup()
  renderPage()
  await table()
  await user.click(screen.getByRole('button', { name: /Cómo se cuentan los puntos/ }))
  expect(screen.getByRole('dialog', { name: '¿Cómo se cuentan los puntos?' })).toHaveTextContent('7B50 pts')
  await user.keyboard('{Escape}')
  expect(screen.getByRole('list', { name: 'Reyes del muro' })).toHaveTextContent('1 bloque')
  expect(screen.getByRole('list', { name: 'Actividad del grupo' })).toHaveTextContent('Pau · un bloque')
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
  expect(screen.getAllByRole('button', { name: /^Reto / }).every((b) => b.className === 'reto')).toBe(true)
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


test('una pared con fecha fin cercana avisa de su despedida; sin fecha, no', async () => {
  walls.list = [{ id: 'w1', site_id: 's1', is_active: true, name: 'Enero', ends_on: '2026-03-15' }, { id: 'w2', site_id: 's1', is_active: true, name: 'Otra' }]
  renderPage()
  const link = await screen.findByRole('link', { name: /Quedan 5 días/ })
  expect(link).toHaveAttribute('href', '/despedida/w1')
  expect(screen.getAllByRole('link', { name: /Despedida de/ })).toHaveLength(1)
  walls.list = []
})

describe('la guía', () => {
  const walk = async (user: ReturnType<typeof userEvent.setup>) => {
    const seen: string[] = []
    await screen.findByRole('button', { name: 'Saltar' }, { timeout: 3000 })
    for (;;) {
      seen.push(document.querySelector('.g-nota strong')!.textContent!)
      const end = screen.queryByRole('button', { name: 'Entendido' })
      await user.click(end ?? screen.getByRole('button', { name: 'Siguiente' }))
      if (end) return seen
    }
  }
  beforeEach(() => { auth.profile = { id: 'u1', display_name: 'Yo', hide_ranking: false, challenges: {}, guides_seen: [] } })

  test('explica tu mes, los retos y los reyes', async () => {
    renderPage()
    expect(await walk(userEvent.setup())).toEqual(['Tu mes', 'Ponte un reto', 'Los reyes'])
  })

  test('sin nadie en el muro solo explica los retos; con todos puestos señala el primero', async () => {
    auth.profile.id = 'u2'
    api.listClimbs.mockResolvedValue([])
    const one = { metric: 'bloques', target: 5 }
    auth.profile.challenges = { week: one, month: one, year: one }
    renderPage()
    expect(await screen.findByRole('dialog', { name: 'Ponte un reto' }, { timeout: 3000 })).toHaveTextContent('1 de 1')
  })
})
