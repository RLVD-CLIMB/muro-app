import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { menuOptions } from '../test/menu.ts'

const api = vi.hoisted(() => ({
  listLinks: vi.fn(async () => [{ coach_id: 'k', client_id: 'c', status: 'activo', created_at: '' }] as unknown[]),
  listPlans: vi.fn(async () => [] as unknown[]),
  listGroups: vi.fn(async () => [] as unknown[]),
  clientLevels: vi.fn(async () => new Map([['c', 'intermedio']])),
  listExercises: vi.fn(async () => [] as unknown[]),
  listSessionLogs: vi.fn(async () => [] as unknown[]),
  listExerciseLogs: vi.fn(async () => [] as unknown[]),
  getPlan: vi.fn(),
  setClientGoal: vi.fn(async (..._a: unknown[]) => {}),
  listClientsSessionLogs: vi.fn(async () => [] as unknown[]),
  copyPlan: vi.fn(),
  moveClientSession: vi.fn(async (..._a: unknown[]) => {}),
  removeFromGroup: vi.fn(),
  endCoaching: vi.fn(),
  listClimbLogs: vi.fn(async () => []),
}))
vi.mock('../data/questionnaires.ts', () => ({ listRequests: vi.fn(async () => []), listQuestionnaires: vi.fn(async () => []) }))
vi.mock('../data/training.ts', () => api)
const unread = vi.hoisted(() => vi.fn(async () => [] as unknown[]))
const inbox = vi.hoisted(() => vi.fn((_cb: () => void) => () => {}))
vi.mock('../data/chat.ts', () => ({ listUnread: unread, watchInbox: inbox }))
type Props = { name: string; subtitle?: string; readOnly?: boolean; others?: number; reply?: { label: string } | null; sessionLabel?: (id: string) => string | undefined; onReplied?: () => void; onBack: () => void; onOpenProfile?: () => void }
vi.mock('./chat/Conversation.tsx', () => ({ Conversation: (p: Props) => (
  <section aria-label={`Conversación con ${p.name}`}>
    {[p.subtitle, p.readOnly ? 'solo leer' : 'se puede escribir', `otros ${p.others}`, p.reply && `sobre ${p.reply.label}`, p.sessionLabel?.('L1')].filter(Boolean).join(' | ')}
    <button type="button" onClick={p.onReplied}>Enviado</button><button type="button" onClick={p.onBack}>Volver</button>{p.onOpenProfile && <button type="button" onClick={p.onOpenProfile}>Ficha</button>}
  </section>
) }))
vi.mock('../data/members.ts', () => ({ listMembers: vi.fn(async () => [{ id: 'k', name: 'Coach' }, { id: 'c', name: 'Clara' }]) }))
const auth = { profile: { id: 'k', is_coach: true } } // el mismo siempre, como en la app
vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => auth }))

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
  expect(screen.queryByRole('region', { name: 'Molestia' })).toBeNull() // ya la dice la última
  await waitFor(() => expect(last).toHaveTextContent('Lunes · Dedos máxEsfuerzo: justo“Me dolió un dedo”'))

  await user.click(screen.getByRole('button', { name: 'Responder' }))
  const chat = await screen.findByRole('region', { name: 'Conversación con Clara' })
  expect(chat).toHaveTextContent('Semana 1 de 4 · Fuerza | se puede escribir | otros 0 | sobre «Dedos máx» del 4 ene | «Dedos máx» del 4 ene')
  expect(screen.queryByRole('tab')).toBeNull()
  // Contestada, lo siguiente ya no va sobre esa sesión; y la flecha vuelve a la ficha
  await user.click(within(chat).getByRole('button', { name: 'Enviado' }))
  expect(chat).not.toHaveTextContent('sobre «Dedos')
  await user.click(within(chat).getByRole('button', { name: 'Volver' }))
  expect(screen.getByRole('region', { name: 'Última sesión' })).toBeInTheDocument()
})

test('con quien ya no entrenas, la conversación se puede leer; la ficha, no', async () => {
  api.listLinks.mockResolvedValueOnce([{ coach_id: 'k', client_id: 'c', status: 'terminado', created_at: '' }])
  const view = renderAt('c?ver=chat')
  const chat = await screen.findByRole('region', { name: 'Conversación con Clara' })
  expect(chat).toHaveTextContent('solo leer')
  expect(within(chat).queryByRole('button', { name: 'Ficha' })).toBeNull()
  view.unmount()
  api.listLinks.mockResolvedValueOnce([{ coach_id: 'k', client_id: 'c', status: 'terminado', created_at: '' }])
  renderAt('c')
  expect(await screen.findByText('No entrenas a esta persona.')).toBeInTheDocument()
})

test('en el chat se avisa de lo que espera en otras conversaciones', async () => {
  unread.mockResolvedValue([{ coach_id: 'k', client_id: 'c' }, { coach_id: 'k', client_id: 'z' }, { coach_id: 'k', client_id: 'z' }, { coach_id: 'otro', client_id: 'k' }])
  renderAt('c?ver=chat')
  await waitFor(() => expect(screen.getByRole('region', { name: 'Conversación con Clara' })).toHaveTextContent('otros 1'))
  // Escribe alguien más con la conversación abierta
  unread.mockResolvedValue([{ coach_id: 'k', client_id: 'y' }, { coach_id: 'k', client_id: 'z' }])
  act(() => { for (const [cb] of inbox.mock.calls) cb() })
  await waitFor(() => expect(screen.getByRole('region', { name: 'Conversación con Clara' })).toHaveTextContent('otros 2'))
})

test('una molestia de esta semana sigue a la vista aunque la última sesión fuera bien', async () => {
  const user = userEvent.setup()
  const log = { plan_id: 'p', week: 1, done: true }
  api.listSessionLogs.mockResolvedValue([
    { ...log, id: 'L0', plan_session_id: 's1', scheduled_date: '2026-12-28', date: '2026-12-28', rpe: 5, comment: 'Dolor en el codo' }, // hace más de una semana
    { ...log, id: 'L1', plan_session_id: 's1', scheduled_date: '2027-01-04', date: '2027-01-04', rpe: 5, comment: 'Me dolió un dedo' },
    { ...log, id: 'L2', plan_session_id: 's2', scheduled_date: '2027-01-06', date: '2027-01-06', rpe: 5, comment: 'Todo bien' },
  ])
  renderAt('c')
  expect(await screen.findByRole('region', { name: 'Última sesión' })).toHaveTextContent('Todo bien')
  const hurt = screen.getAllByRole('region', { name: 'Molestia' })
  expect(hurt).toHaveLength(1)
  expect(hurt[0]).toHaveTextContent('Lunes · Dedos máx')
  expect(hurt[0]).toHaveTextContent('Me dolió un dedo')
  await user.click(within(hurt[0]!).getByRole('button', { name: 'Responder' }))
  expect(screen.getByRole('region', { name: 'Conversación con Clara' })).toHaveTextContent('sobre «Dedos máx» del 4 ene')
})

test('su plan se ve sin poder hacer sus sesiones', async () => {
  const user = userEvent.setup()
  renderAt('c')
  await user.click(await screen.findByRole('button', { name: /Su calendario/ }))
  expect(await screen.findByRole('region', { name: 'Su plan' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Empezar sesión' })).not.toBeInTheDocument()
})

test('el entrenador abre la sesión saltada y la pasa a otro día', async () => {
  const user = userEvent.setup()
  api.listSessionLogs.mockResolvedValue([])
  renderAt('c?ver=calendario&dia=2027-01-04')
  expect(await screen.findByRole('heading', { name: 'Dedos máx' })).toBeInTheDocument()
  api.listSessionLogs.mockResolvedValue([{ id: 'L', plan_id: 'p', plan_session_id: 's1', week: 1, scheduled_date: '2027-01-04', date: '2027-01-07', done: false, rpe: null, comment: '' }])
  const options = await menuOptions(user, 'Mover a')
  // Desde hoy (miércoles 6), siete días: lo pasado no se ofrece y se puede dejar para el lunes
  expect(options.map((o) => o.textContent)).toEqual(['Mié 6 de enero', 'Jue 7 de enero', 'Vie 8 de enero', 'Sáb 9 de enero', 'Dom 10 de enero', 'Lun 11 de enero', 'Mar 12 de enero'])
  await user.click(options[1]!)
  expect(api.moveClientSession).toHaveBeenCalledWith('c', 's1', 1, '2027-01-07')
  // Se queda mirando el día nuevo, con la sesión ya puesta
  expect(await screen.findByText(/movida/)).toBeInTheDocument()
  expect(screen.getByText('Jue 7 de enero', { selector: 'strong' })).toBeInTheDocument()
})

test('un plan que no es del entrenador, o una sesión hecha, no se mueven', async () => {
  api.listPlans.mockResolvedValue([{ ...plan, owner_id: 'c' }])
  api.getPlan.mockResolvedValue({ ...detail, plan: { ...plan, owner_id: 'c' } })
  api.listSessionLogs.mockResolvedValue([])
  const first = renderAt('c?ver=calendario&dia=2027-01-04')
  expect(await screen.findByRole('heading', { name: 'Dedos máx' })).toBeInTheDocument()
  expect(screen.queryByRole('group', { name: 'Mover a' })).toBeNull()
  first.unmount()
  api.listPlans.mockResolvedValue([plan])
  api.getPlan.mockResolvedValue(detail)
  api.listSessionLogs.mockResolvedValue([{ id: 'L1', plan_id: 'p', plan_session_id: 's1', week: 1, scheduled_date: '2027-01-04', date: '2027-01-04', done: true, rpe: 8, comment: '' }])
  renderAt('c?ver=calendario&dia=2027-01-04')
  expect(await screen.findByText(/hecha ✓/)).toBeInTheDocument()
  expect(screen.queryByRole('group', { name: 'Mover a' })).toBeNull()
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

test('de cada ejercicio ve cómo le fue y con cuánto, en el orden del plan; las sesiones antiguas conservan sus series', async () => {
  const user = userEvent.setup()
  api.getPlan.mockResolvedValue({ ...detail, exercises: [{ id: 'e1', session_id: 's1', position: 0, exercise_id: 'x' }, { id: 'e2', session_id: 's1', position: 1, exercise_id: 'y' }] })
  api.listExercises.mockResolvedValue([{ id: 'x', name: 'Dominadas con lastre', category: 'tiron', measure: 'kg' }, { id: 'y', name: 'Plancha', category: 'core', measure: 'segundos' }])
  const mark = { client_id: 'c', session_log_id: 'L1', date: '2027-01-04', note: '' }
  api.listExerciseLogs.mockResolvedValue([
    { ...mark, id: 'm2', session_exercise_id: 'e2', exercise_id: 'y', value: null, rpe: null, sets_done: [{ p: null, e: 5 }, { p: null, e: 9 }] },
    { ...mark, id: 'm1', session_exercise_id: 'e1', exercise_id: 'x', value: 12.5, rpe: 7, sets_done: [] },
  ])
  renderAt('c')
  const last = await screen.findByRole('region', { name: 'Última sesión' })
  const lines = () => [...last.querySelectorAll('small')].map((x) => x.textContent)
  await waitFor(() => expect(lines()).toEqual(['Esfuerzo: justo', 'Dominadas con lastre: justo · 12,5\u00a0kg', 'Plancha: por serie: fácil, muy duro']))
  await user.click(screen.getByRole('button', { name: /Todas sus sesiones/ }))
  expect(await screen.findByRole('list', { name: 'Sesiones hechas' })).toHaveTextContent('4 ene · justoDominadas con lastre: justo · 12,5 kg')
})
