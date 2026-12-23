import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'

const live = vi.hoisted(() => ({ push: (_m: unknown) => {} }))
const api = vi.hoisted(() => ({
  listLinks: vi.fn(async () => [{ coach_id: 'k', client_id: 'c', status: 'activo', created_at: '' }] as unknown[]),
  listPlans: vi.fn(async () => [] as unknown[]),
  listGroups: vi.fn(async () => [] as unknown[]),
  clientLevels: vi.fn(async () => new Map([['c', 'intermedio']])),
  listExercises: vi.fn(async () => [] as unknown[]),
  listSessionLogs: vi.fn(async () => [] as unknown[]),
  listExerciseLogs: vi.fn(async () => [] as unknown[]),
  getPlan: vi.fn(),
  listMessages: vi.fn(async () => [] as unknown[]),
  sendMessage: vi.fn(async (..._a: unknown[]) => ({ id: 'm2', coach_id: 'k', client_id: 'c', sender_id: 'k', session_log_id: 'L1', body: 'Muy bien', created_at: '2027-01-06T10:00:00Z' })),
  watchMessages: vi.fn((_c: string, _k: string, cb: (m: unknown) => void) => { live.push = cb; return () => {} }),
  markRead: vi.fn(async () => {}),
  setClientGoal: vi.fn(async (..._a: unknown[]) => {}),
  listUnread: vi.fn(async () => [] as unknown[]),
  listClientsSessionLogs: vi.fn(async () => [] as unknown[]),
  copyPlan: vi.fn(),
  removeFromGroup: vi.fn(),
  endCoaching: vi.fn(),
  listClimbLogs: vi.fn(async () => []),
}))
vi.mock('../data/questionnaires.ts', () => ({ listRequests: vi.fn(async () => []), listQuestionnaires: vi.fn(async () => []) }))
vi.mock('../data/training.ts', () => api)
vi.mock('../data/members.ts', () => ({ listMembers: vi.fn(async () => [{ id: 'k', name: 'Coach' }, { id: 'c', name: 'Clara' }]) }))
vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => ({ profile: { id: 'k', is_coach: true } }) }))

const { ClientPanel } = await import('./ClientPanel.tsx')

const plan = { id: 'p', owner_id: 'k', name: 'Temporada', start_date: '2027-01-04', client_id: 'c', group_id: null, parent_plan_id: null, notes: '' }
const detail = {
  plan,
  blocks: [{ id: 'b', position: 0, name: 'Fuerza', goal: 'fuerza', weeks: 4, custom_weeks: [] }],
  sessions: [
    { id: 's1', block_id: 'b', week: null, weekday: 0, position: 0, kind: 'dedos', title: 'Dedos máx', notes: '' },
    { id: 's2', block_id: 'b', week: null, weekday: 2, position: 0, kind: 'gimnasio', title: 'Gimnasio', notes: '' },
  ],
  exercises: [],
}

const renderAt = (id: string) => render(
  <MemoryRouter initialEntries={[`/entreno/clientes/${id}`]}>
    <Routes><Route path="/entreno/clientes/:id" element={<ClientPanel today="2027-01-06" />} /></Routes>
  </MemoryRouter>,
)

beforeEach(() => {
  vi.clearAllMocks()
  api.listPlans.mockResolvedValue([plan])
  api.getPlan.mockResolvedValue(detail)
  api.listSessionLogs.mockResolvedValue([
    { id: 'L1', plan_id: 'p', plan_session_id: 's1', week: 1, scheduled_date: '2027-01-04', date: '2027-01-04', done: true, rpe: 8, comment: 'Me dolió un dedo' },
  ])
})

test('el entrenador ve cómo va y responde a su último comentario por el chat', async () => {
  const user = userEvent.setup()
  renderAt('c')
  expect(await screen.findByRole('heading', { name: 'Clara' })).toBeInTheDocument()
  expect(screen.getByText(/nivel intermedio/)).toBeInTheDocument()
  const last = await screen.findByRole('region', { name: 'Última sesión' })
  await waitFor(() => expect(last).toHaveTextContent('Lunes · Dedos máxEsfuerzo 8 de 10“Me dolió un dedo”'))

  await user.click(screen.getByRole('button', { name: 'Responder' }))
  const chat = screen.getByRole('region', { name: 'Chat con Clara' })
  expect(chat).toHaveTextContent('Sobre «Dedos máx» del 4 ene')
  await user.type(within(chat).getByLabelText('Mensaje'), 'Muy bien')
  await user.click(within(chat).getByRole('button', { name: 'Enviar' }))
  expect(api.sendMessage).toHaveBeenCalledWith('k', 'c', 'Muy bien', 'L1')
  const messages = within(chat).getByRole('list', { name: 'Mensajes' })
  expect(messages).toHaveTextContent('Sobre «Dedos máx» del 4 eneMuy bien')

  // Llega en vivo la respuesta del cliente
  act(() => live.push({ id: 'm3', coach_id: 'k', client_id: 'c', sender_id: 'c', session_log_id: null, body: 'Gracias', created_at: '2027-01-06T10:01:00Z' }))
  expect(messages).toHaveTextContent('Gracias')
})

test('su plan se ve sin poder hacer sus sesiones', async () => {
  const user = userEvent.setup()
  renderAt('c')
  await user.click(await screen.findByRole('button', { name: /Su calendario/ }))
  expect(await screen.findByRole('region', { name: 'Su plan' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Empezar sesión' })).not.toBeInTheDocument()
})

test('a quien no entrena no se le ve', async () => {
  api.listLinks.mockResolvedValueOnce([])
  renderAt('c')
  expect(await screen.findByText('No entrenas a esta persona.')).toBeInTheDocument()
  expect(api.listSessionLogs).not.toHaveBeenCalled()
})

test('el entrenador apunta qué quiere conseguir su cliente', async () => {
  const user = userEvent.setup()
  renderAt('c')
  await user.click(await screen.findByRole('button', { name: /Cambiar objetivo/ }))
  await user.type(screen.getByLabelText('Qué quiere conseguir'), 'Hacer 10 dominadas')
  await user.click(screen.getByRole('button', { name: 'Guardar objetivo' }))
  expect(api.setClientGoal).toHaveBeenCalledWith('k', 'c', 'Hacer 10 dominadas')
  expect(await screen.findByText('Guardado')).toBeInTheDocument()
})
