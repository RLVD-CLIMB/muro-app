import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { choose } from '../test/menu.ts'

const api = vi.hoisted(() => ({
  getPlan: vi.fn(),
  listExercises: vi.fn(async () => [] as unknown[]),
  listLinks: vi.fn(async () => [{ coach_id: 'k', client_id: 'c', status: 'activo' }]),
  listGroups: vi.fn(async () => [] as unknown[]),
  listPlans: vi.fn(async () => [detail.plan]),
  listPlanBlocks: vi.fn(async () => []), listWeekKinds: vi.fn(async () => []),
  clientLevels: vi.fn(async () => new Map()),
  savePlan: vi.fn(async (..._a: unknown[]) => ({ id: 'p2' })),
  saveBlock: vi.fn(async (..._a: unknown[]) => ({ id: 'b2' })),
  saveSession: vi.fn(async (..._a: unknown[]) => ({ id: 's9' })),
  saveSessionExercise: vi.fn(async (..._a: unknown[]) => ({})),
  removeFromGroup: vi.fn(async (..._a: unknown[]) => {}),
  deleteBlock: vi.fn(), deletePlan: vi.fn(), deleteSession: vi.fn(), deleteSessionExercise: vi.fn(), copyPlan: vi.fn(),
  listUsedExercises: vi.fn(async () => []), listExerciseLogs: vi.fn(async () => []), listWallProblems: vi.fn(async () => []), saveExercise: vi.fn(),
}))
vi.mock('../data/training.ts', () => api)
vi.mock('../data/members.ts', () => ({ listMembers: vi.fn(async () => [{ id: 'c', name: 'Clara' }]) }))
const auth = vi.hoisted(() => ({ profile: { id: 'k', is_coach: true, is_self_coached: false } }))
vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => auth }))

const { PlanEditor } = await import('./PlanEditor.tsx')

function Donde() { const l = useLocation(); return <output data-testid="donde">{l.pathname + l.search}</output> }
const renderAt = (path: string) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes><Route path="/entreno/planes/:id" element={<PlanEditor today="2027-01-06" />} /><Route path="/entreno" element={<Donde />} /></Routes>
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

test('dice para quién es y desde cuándo, y cambiar la fecha lo guarda sin tocar a la persona', async () => {
  renderAt('/entreno/planes/p')
  expect(await screen.findByText('Clara')).toBeInTheDocument()
  expect(document.querySelector('.for-row')).toHaveTextContent('Para Clara desde el11 ene')
  fireEvent.change(screen.getByLabelText('Empieza la semana del'), { target: { value: '2027-01-20' } })
  await waitFor(() => expect(api.savePlan).toHaveBeenCalledWith({ name: 'Temporada', start_date: '2027-01-18', client_id: 'c', group_id: null }, 'p'))
})

test('una plantilla dice que se asigna una copia', async () => {
  const user = userEvent.setup()
  api.getPlan.mockResolvedValue({ ...detail, plan: { ...detail.plan, client_id: null } })
  renderAt('/entreno/planes/p')
  expect(await screen.findByText('Plantilla · se asigna una copia a cada persona')).toBeInTheDocument()
  expect(screen.queryByLabelText('Empieza la semana del')).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Asignar' }))
  const sheet = within(screen.getByRole('dialog', { name: 'Asignar «Temporada»' }))
  await user.click(await sheet.findByRole('button', { name: /^Clara/ }))
  await user.click(sheet.getByRole('button', { name: 'Asignar a Clara' }))
  await waitFor(() => expect(api.copyPlan).toHaveBeenCalledWith('p', { client: 'c' }, '2027-01-11'))
  expect(await screen.findByText('✓ Asignado a Clara')).toBeInTheDocument()
})

test('«Guardar como plantilla» crea la copia sin persona y lo dice', async () => {
  const user = userEvent.setup()
  api.copyPlan.mockResolvedValue('p9')
  renderAt('/entreno/planes/p')
  await user.click(await screen.findByRole('button', { name: 'Más opciones del plan' }))
  await user.click(screen.getByRole('button', { name: 'Guardar como plantilla' }))
  expect(api.copyPlan).toHaveBeenCalledWith('p', {})
  expect(await screen.findByText('✓ Guardada en tus plantillas')).toBeInTheDocument()
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('la línea de tiempo, la semana tipo y retocar una semana', async () => {
  const user = userEvent.setup()
  renderAt('/entreno/planes/p')
  const timeline = await screen.findByRole('list', { name: 'Línea de tiempo' })
  expect(within(timeline).getByRole('listitem')).toHaveTextContent('Fuerza4 sem')
  expect(screen.getByText(/4 semanas · del 11 ene 2027 al 7 feb 2027/)).toBeInTheDocument()

  const days = screen.getByRole('list', { name: 'Días' })
  expect(within(days).getAllByRole('listitem')[0]).toHaveTextContent('LDedos máx1 ejercicio')

  await user.click(screen.getByRole('button', { name: 'Añadir una fase' }))
  expect(api.saveBlock).toHaveBeenCalledWith({ plan_id: 'p', position: 1, name: 'Fase 2', goal: 'base', weeks: 4 })

  await user.click(screen.getByRole('button', { name: 'Semana 4' }))
  expect(screen.getByText(/La semana 4 sigue la semana tipo/)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Retocar esta semana' }))
  expect(api.saveSession).toHaveBeenCalledWith({ block_id: 'b', week: 4, weekday: 0, position: 0, kind: 'dedos', title: 'Dedos máx', notes: '' })
  expect(api.saveSessionExercise).toHaveBeenCalledWith(expect.objectContaining({ session_id: 's9', load_pct: 85, test_exercise_id: 't', sets: 5 }))
  expect(api.saveBlock).toHaveBeenLastCalledWith({ custom_weeks: [4] }, 'b')
})

const lib = [{ id: 'x', owner_id: null, name: 'Suspensión', category: 'dedos', description: '', photo_path: null, video_url: null, measure: 'segundos', is_test: false, evidence: '', min_level: null },
  { id: 't', owner_id: null, name: 'Test', category: 'dedos', description: '', photo_path: null, video_url: null, measure: 'kg', is_test: true, evidence: '', min_level: null }]

test('«+» en un día copia una sesión del plan, con sus ejercicios', async () => {
  const user = userEvent.setup()
  renderAt('/entreno/planes/p')
  await user.click(await screen.findByRole('button', { name: 'Añadir al miércoles' }))
  const sheet = screen.getByRole('dialog', { name: 'Añadir al miércoles' })
  await user.click(within(sheet).getByRole('button', { name: /Dedos máx.*1 ejercicio/ }))
  expect(api.saveSession).toHaveBeenCalledWith({ block_id: 'b', week: null, weekday: 2, position: 0, kind: 'dedos', title: 'Dedos máx', notes: '' })
  expect(api.saveSessionExercise).toHaveBeenCalledWith(expect.objectContaining({ session_id: 's9', sets: 5, load_pct: 85 }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})

test('una sesión nueva se crea y se abre, y desde ella se vuelve al plan', async () => {
  const user = userEvent.setup()
  renderAt('/entreno/planes/p')
  await user.click(await screen.findByRole('button', { name: 'Añadir al miércoles' }))
  api.getPlan.mockResolvedValue({ ...detail, sessions: [...detail.sessions, { id: 's9', block_id: 'b', week: null, weekday: 2, position: 0, kind: 'gimnasio', title: 'Gimnasio', notes: '' }] })
  await user.click(screen.getByRole('button', { name: 'Sesión nueva' }))
  expect(api.saveSession).toHaveBeenCalledWith({ block_id: 'b', week: null, weekday: 2, position: 0, kind: 'gimnasio', title: 'Gimnasio', notes: '' })
  expect(await screen.findByRole('heading', { name: 'Gimnasio' })).toBeInTheDocument()
  expect(screen.getByText('Esta sesión aún no tiene ejercicios.')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Plan' }))
  expect(await screen.findByRole('heading', { name: 'Temporada' })).toBeInTheDocument()
})

test('en un plan sin sesiones, «+» crea la primera sin preguntar', async () => {
  const user = userEvent.setup()
  api.getPlan.mockResolvedValue({ ...detail, sessions: [], exercises: [] })
  renderAt('/entreno/planes/p')
  await user.click(await screen.findByRole('button', { name: 'Añadir al lunes' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(api.saveSession).toHaveBeenCalledTimes(1)
})

test('los números de un ejercicio guardan rangos, cuántas podría hacer y la parte de la sesión', async () => {
  const user = userEvent.setup()
  api.listExercises.mockResolvedValue(lib)
  renderAt('/entreno/planes/p')
  await user.click(await screen.findByRole('button', { name: /Dedos máx/ }))
  await user.click(await screen.findByRole('button', { name: /Suspensión.*85 %/ }))
  const sheet = within(screen.getByRole('dialog', { name: 'Suspensión' }))
  await user.click(sheet.getByRole('button', { name: 'Más opciones' }))
  await user.click(sheet.getByRole('button', { name: 'Series, hasta Sin tope' }))
  await user.click(sheet.getByRole('button', { name: 'Más series, hasta' }))
  await user.click(sheet.getByRole('button', { name: 'Cuántas podría hacer Sin decir' }))
  await user.click(sheet.getByRole('button', { name: 'Más podría hacer' }))
  await user.click(sheet.getByRole('button', { name: 'Parte de la sesión Parte principal' }))
  await user.click(sheet.getByRole('button', { name: 'Compensatorio' }))
  await user.click(sheet.getByRole('button', { name: 'Listo' }))
  expect(api.saveSessionExercise).toHaveBeenCalledWith({ sets_max: 6, ce_max: 11, section: 'compensatorio' }, 'e1')
})

test('el plan de un grupo avisa de que lo que cambies llega a todos', async () => {
  api.getPlan.mockResolvedValue({ ...detail, plan: { ...detail.plan, client_id: null, group_id: 'g' } })
  api.listGroups.mockResolvedValue([{ id: 'g', coach_id: 'k', name: 'Martes', members: ['c'] }])
  renderAt('/entreno/planes/p')
  expect(await screen.findByText('Grupo Martes')).toBeInTheDocument()
  expect(screen.getByText(/lo que cambies llega a todos/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Asignar a otros' })).toBeInTheDocument()
})

test('quien se entrena solo no ve nada de asignar', async () => {
  auth.profile = { id: 'k', is_coach: false, is_self_coached: true }
  api.getPlan.mockResolvedValue({ ...detail, plan: { ...detail.plan, client_id: 'k' } })
  renderAt('/entreno/planes/p')
  expect(await screen.findByRole('heading', { name: 'Temporada' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Asignar/ })).toBeNull()
  expect(screen.getByLabelText('Empieza la semana del')).toBeInTheDocument()
  auth.profile = { id: 'k', is_coach: true, is_self_coached: false }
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

test('una semana sin retocar enseña lo de la semana tipo, y al tocar un día ofrece cambiarla solo ahí', async () => {
  const user = userEvent.setup()
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true)
  renderAt('/entreno/planes/p')
  await user.click(await screen.findByRole('button', { name: 'Semana 2' }))
  const days = within(screen.getByRole('list', { name: 'Días' }))
  expect(days.getAllByRole('listitem')[0]).toHaveTextContent('LDedos máx1 ejercicio')
  // Sin aceptar no se toca nada, ni se abre la sesión de la semana tipo creyendo que es la de esa semana
  await user.click(days.getByRole('button', { name: /Dedos máx/ }))
  expect(screen.getByRole('heading', { name: 'Temporada' })).toBeInTheDocument()
  expect(api.saveSession).not.toHaveBeenCalled()
  await user.click(days.getByRole('button', { name: 'Añadir al martes' }))
  expect(api.saveSession).toHaveBeenCalledWith(expect.objectContaining({ block_id: 'b', week: 2, weekday: 0, title: 'Dedos máx' }))
  expect(api.saveBlock).toHaveBeenLastCalledWith({ custom_weeks: [2] }, 'b')
  confirm.mockRestore()
})

test.each([['una plantilla', null, '/entreno?tab=planes&ver=plantillas'], ['el plan de un cliente', 'c', '/entreno?tab=planes']])('al borrar %s se vuelve a su lista', async (_, client_id, list) => {
  const user = userEvent.setup()
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
  api.getPlan.mockResolvedValue({ ...detail, plan: { ...detail.plan, client_id } })
  renderAt('/entreno/planes/p')
  await user.click(await screen.findByRole('button', { name: 'Más opciones del plan' }))
  await user.click(screen.getByRole('button', { name: 'Borrar plan…' }))
  expect(await screen.findByTestId('donde')).toHaveTextContent(list)
  expect(api.deletePlan).toHaveBeenCalledWith('p')
  confirm.mockRestore()
})
