import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { choose } from '../test/menu.ts'

const api = vi.hoisted(() => ({
  getPlan: vi.fn(),
  listExercises: vi.fn(async () => [] as unknown[]),
  listLinks: vi.fn(async () => [{ coach_id: 'k', client_id: 'c', status: 'activo' }]),
  listGroups: vi.fn(async () => [] as unknown[]),
  clientLevels: vi.fn(async () => new Map()),
  savePlan: vi.fn(async (..._a: unknown[]) => ({ id: 'p2' })),
  saveBlock: vi.fn(async (..._a: unknown[]) => ({ id: 'b2' })),
  saveSession: vi.fn(async (..._a: unknown[]) => ({ id: 's9' })),
  saveSessionExercise: vi.fn(async (..._a: unknown[]) => ({})),
  removeFromGroup: vi.fn(async (..._a: unknown[]) => {}),
  deleteBlock: vi.fn(), deletePlan: vi.fn(), deleteSession: vi.fn(), deleteSessionExercise: vi.fn(), copyPlan: vi.fn(),
}))
vi.mock('../data/training.ts', () => api)
vi.mock('../data/members.ts', () => ({ listMembers: vi.fn(async () => [{ id: 'c', name: 'Clara' }]) }))
const auth = vi.hoisted(() => ({ profile: { id: 'k', is_coach: true, is_self_coached: false } }))
vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => auth }))

const { PlanEditor } = await import('./PlanEditor.tsx')

const renderAt = (path: string) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes><Route path="/entreno/planes/:id" element={<PlanEditor today="2027-01-06" />} /><Route path="/entreno" element={<p>Entreno</p>} /></Routes>
  </MemoryRouter>,
)

const detail = {
  plan: { id: 'p', owner_id: 'k', name: 'Temporada', start_date: '2027-01-11', client_id: 'c', group_id: null, parent_plan_id: null, notes: '' },
  blocks: [{ id: 'b', position: 0, name: 'Fuerza', goal: 'fuerza', weeks: 4, custom_weeks: [] }],
  sessions: [{ id: 's1', block_id: 'b', week: null, weekday: 0, position: 0, kind: 'dedos', title: 'Dedos máx', notes: '' }],
  exercises: [{ id: 'e1', session_id: 's1', position: 0, exercise_id: 'x', sets: 5, reps: null, work_s: 10, rest_s: null, set_rest_s: 180,
    load_kg: null, load_pct: 85, test_exercise_id: 't', rpe_target: null, grade_min: null, grade_max: null, problem_ids: [], notes: '' }],
}

beforeEach(() => {
  vi.clearAllMocks()
  api.getPlan.mockResolvedValue(detail)
})

test('un plan nuevo empieza el lunes siguiente y se guarda para el cliente elegido', async () => {
  const user = userEvent.setup()
  renderAt('/entreno/planes/nuevo')
  await user.type(await screen.findByLabelText('Nombre'), 'Base invierno')
  expect(screen.getByLabelText('Empieza la semana del')).toHaveValue('2027-01-11')
  await screen.findByText('Plantilla (sin asignar)')
  await choose(user, 'Para', 'Clara')
  await user.click(screen.getByRole('button', { name: 'Crear plan' }))
  expect(api.savePlan).toHaveBeenCalledWith({ name: 'Base invierno', start_date: '2027-01-11', client_id: 'c', group_id: null }, undefined)
})

test('la línea de tiempo, la semana tipo y retocar una semana', async () => {
  const user = userEvent.setup()
  renderAt('/entreno/planes/p')
  const timeline = await screen.findByRole('list', { name: 'Línea de tiempo' })
  expect(within(timeline).getByRole('listitem')).toHaveTextContent('Fuerza4 sem')
  expect(screen.getByText(/4 semanas · del 11 ene 2027 al 7 feb 2027/)).toBeInTheDocument()

  const days = screen.getByRole('list', { name: 'Días' })
  expect(within(days).getAllByRole('listitem')[0]).toHaveTextContent('LDedos máx')

  await user.click(screen.getByRole('button', { name: 'Añadir bloque de entrenamiento' }))
  expect(api.saveBlock).toHaveBeenCalledWith({ plan_id: 'p', position: 1, name: 'Bloque 2', goal: 'base', weeks: 4 })

  await user.click(screen.getByRole('button', { name: 'Semana 4' }))
  expect(screen.getByText(/La semana 4 sigue la semana tipo/)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Retocar esta semana' }))
  expect(api.saveSession).toHaveBeenCalledWith({ block_id: 'b', week: 4, weekday: 0, position: 0, kind: 'dedos', title: 'Dedos máx', notes: '' })
  expect(api.saveSessionExercise).toHaveBeenCalledWith(expect.objectContaining({ session_id: 's9', load_pct: 85, test_exercise_id: 't', sets: 5 }))
  expect(api.saveBlock).toHaveBeenLastCalledWith({ custom_weeks: [4] }, 'b')
})

test('añadir una sesión a un día de la semana tipo', async () => {
  const user = userEvent.setup()
  renderAt('/entreno/planes/p')
  await user.click(await screen.findByRole('button', { name: 'Añadir sesión el miércoles' }))
  const sheet = screen.getByRole('dialog', { name: 'Nueva sesión' })
  await user.type(within(sheet).getByLabelText('Título'), 'Pesas')
  await user.click(within(sheet).getByRole('button', { name: 'Guardar sesión' }))
  expect(api.saveSession).toHaveBeenCalledWith({ title: 'Pesas', kind: 'dedos', weekday: 2, notes: '', block_id: 'b', week: null, position: 0 }, undefined)
})

test('la prescripción guarda rangos, carácter de esfuerzo y sección', async () => {
  const user = userEvent.setup()
  api.listExercises.mockResolvedValue([{ id: 'x', owner_id: null, name: 'Suspensión', category: 'dedos', description: '', photo_path: null, video_url: null,
    measure: 'segundos', is_test: false, evidence: '', min_level: null }, { id: 't', owner_id: null, name: 'Test', category: 'dedos', description: '', photo_path: null,
    video_url: null, measure: 'kg', is_test: true, evidence: '', min_level: null }])
  renderAt('/entreno/planes/p')
  await user.click(await screen.findByRole('button', { name: /Dedos máx/ }))
  const sheet = screen.getByRole('dialog', { name: 'Dedos máx' })
  await user.click(within(sheet).getByRole('button', { name: 'Editar' }))
  const form = screen.getByRole('dialog', { name: 'Suspensión' })
  await user.type(within(form).getByLabelText('Series hasta (opcional)'), '6')
  await user.type(within(form).getByLabelText('Esfuerzo CE: máximo posible'), '13')
  await choose(user, 'Sección de la sesión', 'Compensatorio')
  await user.click(within(form).getByRole('button', { name: 'Guardar' }))
  expect(api.saveSessionExercise).toHaveBeenCalledWith(expect.objectContaining({ sets: 5, sets_max: 6, work_s: 10, ce_max: 13, section: 'compensatorio' }), 'e1')
})

test('personalizar para alguien copia el plan y lo saca del grupo, para que no vea dos', async () => {
  const user = userEvent.setup()
  api.getPlan.mockResolvedValue({ ...detail, plan: { ...detail.plan, client_id: null, group_id: 'g' } })
  api.listGroups.mockResolvedValue([{ id: 'g', coach_id: 'k', name: 'Martes', members: ['c'] }])
  api.copyPlan.mockResolvedValue('p2')
  renderAt('/entreno/planes/p')
  await screen.findByRole('heading', { name: 'Temporada' })
  await choose(user, 'Personalizar para', 'Clara')
  expect(api.copyPlan).toHaveBeenCalledWith('p', { client: 'c' })
  expect(api.removeFromGroup).toHaveBeenCalledWith('g', 'c')
})

test('una sesión nueva se crea con sus ejercicios en la misma pantalla, con Guardar al final', async () => {
  const user = userEvent.setup()
  api.listExercises.mockResolvedValue([{ id: 'x', owner_id: null, name: 'Suspensión', category: 'dedos', description: '', photo_path: null, video_url: null,
    measure: 'segundos', is_test: false, evidence: '', min_level: null }])
  renderAt('/entreno/planes/p')
  await user.click(await screen.findByRole('button', { name: 'Añadir sesión el miércoles' }))
  const sheet = screen.getByRole('dialog', { name: 'Nueva sesión' })
  await user.type(within(sheet).getByLabelText('Título'), 'Pesas')
  await choose(user, 'Añadir ejercicio', 'Suspensión')
  await user.click(within(screen.getByRole('dialog', { name: 'Suspensión' })).getByRole('button', { name: 'Guardar' }))
  expect(api.saveSession).not.toHaveBeenCalled()
  const save = within(screen.getByRole('dialog', { name: 'Nueva sesión' })).getByRole('button', { name: 'Guardar sesión' })
  const list = screen.getByRole('list', { name: 'Ejercicios de la sesión' })
  expect(list.compareDocumentPosition(save) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  await user.click(save)
  expect(api.saveSessionExercise).toHaveBeenCalledWith(expect.objectContaining({ session_id: 's9', exercise_id: 'x', position: 0 }))
})

test('editar la fase: las semanas se pueden borrar y reescribir, el nombre sigue al objetivo y hay un solo «Guardar»', async () => {
  const user = userEvent.setup()
  api.getPlan.mockResolvedValue({ ...detail, blocks: [{ ...detail.blocks[0], name: 'Bloque 2', weeks: 14 }] })
  renderAt('/entreno/planes/p')
  await user.click(await screen.findByRole('button', { name: 'Editar fase' }))
  const sheet = screen.getByRole('dialog', { name: 'Fase «Bloque 2»' })
  const weeks = within(sheet).getByLabelText('Semanas')
  await user.clear(weeks)
  expect(weeks).toHaveValue(null)
  await user.type(weeks, '8')
  await choose(user, 'Objetivo', 'Resistencia')
  expect(within(sheet).getByLabelText('Nombre')).toHaveValue('Resistencia')
  expect(within(sheet).queryByRole('button', { name: 'Listo' })).not.toBeInTheDocument()
  await user.click(within(sheet).getByRole('button', { name: 'Guardar' }))
  expect(api.saveBlock).toHaveBeenCalledWith({ name: 'Resistencia', goal: 'resistencia', weeks: 8, custom_weeks: [] }, 'b')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})
