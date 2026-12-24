import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import type { Plan } from '../data/training.ts'

const plan = { id: 'p', owner_id: 'k', name: 'Dedos', start_date: '2026-12-21', client_id: 'ainhoa', group_id: null, parent_plan_id: null, notes: '' } as Plan
const ses = (id: string, weekday: number, title: string, kind = 'gimnasio') => ({ id, block_id: 'b', week: null, weekday, position: 0, kind, title, notes: '' })
const detail = {
  plan, blocks: [{ id: 'b', position: 0, name: 'Base', goal: 'base', weeks: 4, custom_weeks: [] }],
  sessions: [ses('s1', 0, 'Dedos máx', 'dedos'), ses('s2', 2, 'Gimnasio'), ses('s3', 2, 'Movilidad', 'movilidad')],
  exercises: [{ id: 'e1', session_id: 's2', position: 0, exercise_id: 'x', sets: 3, reps: 8, load_pct: 80, test_exercise_id: 't', problem_ids: [], notes: '' }],
}
const api = vi.hoisted(() => ({
  getPlan: vi.fn(), listSessionLogs: vi.fn(async (_c: string) => [] as unknown[]), listExerciseLogs: vi.fn(async (_c: string) => [] as unknown[]),
  listExercises: vi.fn(async () => [] as unknown[]), exercisePhotoUrl: (p: string) => p,
}))
vi.mock('../data/training.ts', () => api)
const { ClientView } = await import('./ClientView.tsx')

const onBack = vi.fn()
const abre = (p: Partial<Parameters<typeof ClientView>[0]> = {}) => render(
  <MemoryRouter><ClientView plan={plan} person={{ id: 'ainhoa', name: 'Ainhoa' }} level={null} today="2026-12-23" onBack={onBack} {...p} /></MemoryRouter>)

beforeEach(() => {
  vi.clearAllMocks()
  api.getPlan.mockResolvedValue(detail)
  api.listExercises.mockResolvedValue([{ id: 'x', name: 'Press banca', category: 'empuje', measure: 'kg' }, { id: 't', name: 'Test', category: 'empuje', measure: 'kg', is_test: true }])
  api.listExerciseLogs.mockResolvedValue([{ id: 'm', client_id: 'ainhoa', exercise_id: 't', value: 50, date: '2026-12-01', logged_at: '2026-12-01T10:00:00Z' }])
})

it('ve el plan de Ainhoa sin Empezar, sin lápiz y sin mover', async () => {
  abre()
  expect(screen.getByText('Así lo ve Ainhoa')).toBeInTheDocument()
  expect(await screen.findByText('Esta semana')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Editar mi plan' })).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: /Gimnasio/ }))
  expect(await screen.findByRole('heading', { name: 'Gimnasio' })).toBeInTheDocument()
  expect(screen.getByText(/3 × 8 · 40 kg/)).toBeInTheDocument() // su test, en kilos
  for (const n of [/Empezar/, /Hacerla/, /Mover/, /Tu plan/]) expect(screen.queryByRole('button', { name: n })).toBeNull()
  // La única flecha vuelve primero a su plan y luego sale
  await userEvent.click(screen.getByRole('button', { name: 'Plan' }))
  expect(await screen.findByText('Esta semana')).toBeInTheDocument()
  expect(onBack).not.toHaveBeenCalled()
  await userEvent.click(screen.getByRole('button', { name: 'Plan' }))
  expect(onBack).toHaveBeenCalled()
})

it('desde una sesión abre esa sesión, y volver lleva a ella', async () => {
  abre({ session: 's2' })
  expect(await screen.findByRole('heading', { name: 'Gimnasio' })).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Movilidad' })).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Sesión' }))
  expect(onBack).toHaveBeenCalled()
})

it('una sesión que ella movió se abre en su día nuevo', async () => {
  api.listSessionLogs.mockResolvedValue([{ id: 'l', client_id: 'ainhoa', plan_id: 'p', plan_session_id: 's2', week: 1, scheduled_date: '2026-12-23', date: '2026-12-25', done: false }])
  abre({ session: 's2' })
  expect(await screen.findByText(/Vie 25 de diciembre/)).toBeInTheDocument()
})

it('una plantilla se abre en su primera semana y no enseña marcas del entrenador', async () => {
  abre({ person: null, today: '2027-06-01' })
  expect(screen.getByText('Así lo ve el cliente')).toBeInTheDocument()
  const week = within(await screen.findByRole('region', { name: '21–27 dic' }))
  expect(week.getByRole('button', { name: /Dedos máx/ })).toBeInTheDocument()
  expect(screen.queryByText(/hoy/)).toBeNull()
  expect(api.listSessionLogs).not.toHaveBeenCalled()
  expect(api.listExerciseLogs).not.toHaveBeenCalled()
})
