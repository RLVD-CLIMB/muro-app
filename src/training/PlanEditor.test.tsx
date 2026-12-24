import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router'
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
  sessionStorage.clear()
  window.history.replaceState(null, '')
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
  expect(api.saveBlock).toHaveBeenCalledWith({ plan_id: 'p', position: 1, name: 'Fase 2', goal: 'base', weeks: 4, color: 140 })
  // La fase nueva abre su hoja
  await user.keyboard('{Escape}')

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

test('una fase nueva abre su hoja para ponerle nombre y color', async () => {
  const user = userEvent.setup()
  api.getPlan.mockResolvedValueOnce(detail).mockResolvedValue({ ...detail, blocks: [...detail.blocks, { id: 'b2', position: 1, name: 'Fase 2', goal: 'base', weeks: 4, custom_weeks: [], color: 140 }] })
  renderAt('/entreno/planes/p')
  await user.click(await screen.findByRole('button', { name: 'Añadir una fase' }))
  const sheet = within(await screen.findByRole('dialog', { name: 'Fase «Fase 2»' }))
  expect(within(sheet.getByRole('group', { name: 'Color' })).getByRole('button', { name: 'Verde' })).toHaveAttribute('aria-pressed', 'true')
})

test('el color de la fase: marca el que se ve, guardar sin tocarlo no lo manda y elegir uno sí', async () => {
  const user = userEvent.setup()
  renderAt('/entreno/planes/p')
  await user.click(await screen.findByRole('button', { name: 'Editar fase' }))
  let colors = within(screen.getByRole('group', { name: 'Color' }))
  expect(colors.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Verde', 'Morado', 'Naranja', 'Azul', 'Rosa', 'Turquesa', 'Amarillo', 'Rojo'])
  expect(colors.getByRole('button', { name: 'Morado' })).toHaveAttribute('aria-pressed', 'true')
  await user.click(screen.getByRole('button', { name: 'Guardar' }))
  expect(api.saveBlock).toHaveBeenLastCalledWith({ name: 'Fuerza', goal: 'fuerza', weeks: 4, custom_weeks: [] }, 'b')
  await user.click(await screen.findByRole('button', { name: 'Editar fase' }))
  colors = within(screen.getByRole('group', { name: 'Color' }))
  await user.click(colors.getByRole('button', { name: 'Azul' }))
  expect(colors.getByRole('button', { name: 'Azul' })).toHaveAttribute('aria-pressed', 'true')
  await user.click(screen.getByRole('button', { name: 'Guardar' }))
  expect(api.saveBlock).toHaveBeenLastCalledWith({ name: 'Fuerza', goal: 'fuerza', weeks: 4, custom_weeks: [], color: 255 }, 'b')
})

test('una fase con color propio lo enseña', async () => {
  api.getPlan.mockResolvedValue({ ...detail, blocks: [{ ...detail.blocks[0]!, color: 25 }] })
  renderAt('/entreno/planes/p')
  const item = within(await screen.findByRole('list', { name: 'Línea de tiempo' })).getByRole('listitem')
  expect(item).toHaveAttribute('data-fase', 'propio')
  expect(item.style.getPropertyValue('--h')).toBe('25')
})

// Un borrador: al salir pregunta qué hacer con él
const draft = { ...detail, plan: { ...detail.plan, client_id: null, is_draft: true } }
const saved = { name: 'Temporada', start_date: '2027-01-11', client_id: null, group_id: null, is_draft: false }
const LIST = '/entreno?tab=planes&ver=plantillas'

function Sonda() {
  const go = useNavigate()
  const guard = (useLocation().state as { borrador?: string } | null)?.borrador
  return <><Donde /><i data-testid="guarda">{guard}</i><button type="button" onClick={() => void go(-1)}>atrás</button></>
}
const renderDraft = (d: unknown = draft) => {
  api.getPlan.mockResolvedValue(d)
  walked()
  if (d !== draft) window.history.replaceState({ idx: 2 }, '') // sin borrador no hay entrada de guarda
  return render(
    <MemoryRouter initialEntries={['/antes', LIST, '/entreno/planes/p']} initialIndex={2}>
      <Routes><Route path="/entreno/planes/:id" element={<PlanEditor today="2027-01-06" />} /><Route path="*" element={null} /></Routes>
      <Sonda />
    </MemoryRouter>,
  )
}
const where = () => screen.getByTestId('donde').textContent
/** El camino que en la app apunta `MotionRouter`: así «subir» vuelve atrás en vez de sustituir. */
const walked = (...more: string[]) => {
  const all = ['/antes', LIST, '/entreno/planes/p', '/entreno/planes/p', ...more]
  sessionStorage.setItem('camino', JSON.stringify(all))
  window.history.replaceState({ idx: all.length - 1 }, '')
}
const back = () => fireEvent.click(screen.getByRole('button', { name: 'atrás' }))
const ready = async () => {
  await screen.findByText('Borrador · se asigna una copia a cada persona')
  await waitFor(() => expect(screen.getByTestId('guarda')).toHaveTextContent('1'))
}
const asked = () => screen.findByRole('dialog', { name: '¿Guardas la plantilla?' })

const exits: [string, () => void, string][] = [
  ['la flecha', () => fireEvent.click(screen.getByRole('link', { name: 'Planes' })), LIST],
  ['una pestaña', () => fireEvent.click(screen.getByRole('tab', { name: 'Clientes' })), '/entreno?tab=clientes'],
  ['«Muro»', () => fireEvent.click(screen.getByRole('link', { name: 'Muro' })), '/'],
  ['el gesto de atrás', back, LIST],
]

const gesture = () => { back(); walked(); window.history.replaceState({ idx: 2 }, '') }
exits[3]![1] = gesture

test.each(exits)('salir de un borrador por %s pregunta, y «Guardar como borrador» sale', async (_, exit, to) => {
  const user = userEvent.setup()
  renderDraft()
  await ready()
  exit()
  await user.click(within(await asked()).getByRole('button', { name: 'Guardar como borrador' }))
  await waitFor(() => expect(where()).toBe(to))
  expect(api.savePlan).not.toHaveBeenCalled()
  expect(api.deletePlan).not.toHaveBeenCalled()
})

test('tras salir de un borrador no queda una entrada de más', async () => {
  const user = userEvent.setup()
  renderDraft()
  await ready()
  fireEvent.click(screen.getByRole('link', { name: 'Planes' }))
  await user.click(within(await asked()).getByRole('button', { name: 'Guardar como borrador' }))
  await waitFor(() => expect(where()).toBe(LIST))
  back()
  await waitFor(() => expect(where()).toBe('/antes'))
})

test('«Guardar plantilla» le quita el borrador y sale', async () => {
  const user = userEvent.setup()
  renderDraft()
  await ready()
  fireEvent.click(screen.getByRole('link', { name: 'Planes' }))
  await user.click(within(await asked()).getByRole('button', { name: 'Guardar plantilla' }))
  expect(api.savePlan).toHaveBeenCalledWith(saved, 'p')
  await waitFor(() => expect(where()).toBe(LIST))
  back()
  await waitFor(() => expect(where()).toBe('/antes'))
})

test('«Descartar» borra el plan y sale; si falla, lo dice y no sale', async () => {
  const user = userEvent.setup()
  renderDraft()
  await ready()
  gesture()
  const sheet = await asked()
  expect(sheet).toHaveTextContent('la borra entera')
  api.deletePlan.mockRejectedValueOnce(new Error('Sin conexión'))
  await user.click(within(sheet).getByRole('button', { name: 'Descartar' }))
  expect(await within(sheet).findByRole('alert')).toHaveTextContent('Sin conexión')
  expect(where()).toBe('/entreno/planes/p')
  await user.click(within(sheet).getByRole('button', { name: 'Descartar' }))
  await waitFor(() => expect(where()).toBe(LIST))
  expect(api.deletePlan).toHaveBeenLastCalledWith('p')
})

test('«Seguir editando» se queda, y el atrás vuelve a preguntar', async () => {
  const user = userEvent.setup()
  renderDraft()
  await ready()
  back()
  await user.click(within(await asked()).getByRole('button', { name: 'Seguir editando' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  back()
  expect(await asked()).toBeInTheDocument()
  expect(where()).toBe('/entreno/planes/p')
})

test('volver de una sesión al plan no pregunta, y desde la sesión las pestañas sí', async () => {
  const user = userEvent.setup()
  renderDraft()
  await ready()
  await user.click(screen.getByRole('button', { name: /Dedos máx/ }))
  back()
  await ready()
  expect(screen.queryByRole('dialog')).toBeNull()
  await user.click(screen.getByRole('button', { name: /Dedos máx/ }))
  walked('/entreno/planes/p')
  fireEvent.click(screen.getByRole('tab', { name: 'Clientes' }))
  await user.click(within(await asked()).getByRole('button', { name: 'Guardar como borrador' }))
  await waitFor(() => expect(where()).toBe('/entreno?tab=clientes'))
})

test('asignar un borrador lo da por guardado y ya no pregunta', async () => {
  const user = userEvent.setup()
  renderDraft()
  await ready()
  api.getPlan.mockResolvedValue({ ...draft, plan: { ...draft.plan, is_draft: false } })
  await user.click(screen.getByRole('button', { name: 'Asignar' }))
  const sheet = within(screen.getByRole('dialog', { name: 'Asignar «Temporada»' }))
  await user.click(await sheet.findByRole('button', { name: /^Clara/ }))
  await user.click(sheet.getByRole('button', { name: 'Asignar a Clara' }))
  await waitFor(() => expect(api.savePlan).toHaveBeenCalledWith(saved, 'p'))
  expect(await screen.findByText('Plantilla · se asigna una copia a cada persona')).toBeInTheDocument()
  await waitFor(() => expect(screen.getByTestId('guarda')).toBeEmptyDOMElement())
  back()
  await waitFor(() => expect(where()).toBe(LIST))
  expect(screen.queryByRole('dialog', { name: '¿Guardas la plantilla?' })).toBeNull()
})

test('una plantilla normal no pregunta', async () => {
  renderDraft({ ...draft, plan: { ...draft.plan, is_draft: false } })
  await screen.findByText('Plantilla · se asigna una copia a cada persona')
  fireEvent.click(screen.getByRole('link', { name: 'Planes' }))
  await waitFor(() => expect(where()).toBe(LIST))
  expect(screen.queryByRole('dialog')).toBeNull()
})
