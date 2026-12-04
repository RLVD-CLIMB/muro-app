import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'

const api = vi.hoisted(() => ({
  listLinks: vi.fn(async () => [] as unknown[]),
  listPlans: vi.fn(async () => [] as unknown[]),
  listGroups: vi.fn(async () => [] as unknown[]),
  listExercises: vi.fn(async () => [] as unknown[]),
  listSessionLogs: vi.fn(async () => [] as unknown[]),
  getPlan: vi.fn(),
  respondInvite: vi.fn(async (..._a: unknown[]) => {}),
  exercisePhotoUrl: (p: string) => `https://fotos/${p}`,
}))
vi.mock('../data/training.ts', () => api)
vi.mock('../data/members.ts', () => ({
  listMembers: vi.fn(async () => [{ id: 'k', name: 'Kike' }, { id: 'u1', name: 'Yo' }]),
}))
const auth = vi.hoisted(() => ({ profile: {} as Record<string, unknown> }))
vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => auth }))

const { TrainingPage } = await import('./TrainingPage.tsx')

const renderPage = () => render(<MemoryRouter><TrainingPage today="2027-01-06" /></MemoryRouter>)

const plan = { id: 'p', owner_id: 'k', name: 'Temporada', start_date: '2027-01-04', client_id: 'u1', group_id: null, parent_plan_id: null, notes: '' }
const detail = {
  plan,
  blocks: [{ id: 'b', position: 0, name: 'Fuerza', goal: 'fuerza', weeks: 4, custom_weeks: [] }],
  sessions: [
    { id: 's1', block_id: 'b', week: null, weekday: 0, position: 0, kind: 'dedos', title: 'Dedos máx', notes: '' },
    { id: 's2', block_id: 'b', week: null, weekday: 2, position: 0, kind: 'gimnasio', title: 'Gimnasio', notes: 'Sin prisa' },
  ],
  exercises: [{ id: 'e1', session_id: 's2', position: 0, exercise_id: 'x', sets: 4, reps: 6, load_kg: 20, load_pct: null,
    test_exercise_id: null, work_s: null, rest_s: null, set_rest_s: 90, rpe_target: null, grade_min: null, grade_max: null, problem_ids: [], notes: '' }],
}

beforeEach(() => {
  vi.clearAllMocks()
  auth.profile = { id: 'u1', display_name: 'Yo', is_coach: false, is_self_coached: false }
})

test('quien no entrena ve la presentación', async () => {
  renderPage()
  expect(await screen.findByRole('heading', { name: 'Entrena con un plan' })).toBeInTheDocument()
  expect(screen.queryByRole('tab')).not.toBeInTheDocument()
})

test('el cliente acepta la invitación de su entrenador', async () => {
  const user = userEvent.setup()
  api.listLinks.mockResolvedValue([{ coach_id: 'k', client_id: 'u1', status: 'invitado', created_at: '' }])
  renderPage()
  const invite = await screen.findByRole('region', { name: 'Invitaciones' })
  expect(invite).toHaveTextContent('Kike quiere entrenarte')
  await user.click(within(invite).getByRole('button', { name: 'Aceptar' }))
  expect(api.respondInvite).toHaveBeenCalledWith('k', true)
})

test('el cliente ve su día, su semana y su mes', async () => {
  const user = userEvent.setup()
  api.listPlans.mockResolvedValue([plan])
  api.getPlan.mockResolvedValue(detail)
  api.listExercises.mockResolvedValue([{ id: 'x', owner_id: null, name: 'Press banca', category: 'empuje', description: 'Compensatorio',
    photo_path: null, video_url: null, measure: 'kg', is_test: false }])
  renderPage()
  // Hoy (miércoles 6): la sesión de gimnasio con su prescripción
  expect(await screen.findByRole('heading', { name: 'Gimnasio' })).toBeInTheDocument()
  expect(screen.getByText('Fuerza · semana 1 de 4')).toBeInTheDocument()
  expect(screen.getByText('4 × 6 · +20 kg · descanso 1′30″')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Press banca' }))
  expect(screen.getByRole('dialog', { name: 'Press banca' })).toHaveTextContent('Compensatorio')
  await user.click(screen.getByRole('button', { name: 'Cerrar' }))

  await user.click(screen.getByRole('button', { name: 'Semana' }))
  const week = screen.getByRole('list', { name: 'Semana' })
  expect(within(week).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
    'Lun 4Dedos máx', 'Mar 5Descanso', 'Mié 6Gimnasio', 'Jue 7Descanso', 'Vie 8Descanso', 'Sáb 9Descanso', 'Dom 10Descanso',
  ])
  await user.click(within(week).getByRole('button', { name: /Dedos máx/ }))
  expect(screen.getByRole('heading', { name: 'Dedos máx' })).toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Mes' }))
  expect(screen.getByRole('grid', { name: 'Enero 2027' })).toBeInTheDocument()
  expect(screen.getAllByRole('gridcell', { name: /Dedos máx/ })).toHaveLength(4)
})

test('el entrenador tiene clientes, planes y biblioteca', async () => {
  auth.profile = { id: 'k', display_name: 'Kike', is_coach: true, is_self_coached: false }
  renderPage()
  const tabs = await screen.findAllByRole('tab')
  expect(tabs.map((t) => t.textContent)).toEqual(['Clientes', 'Planes', 'Biblioteca'])
})
