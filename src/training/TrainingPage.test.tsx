import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { choose, menuValue } from '../test/menu.ts'

const api = vi.hoisted(() => ({
  listLinks: vi.fn(async () => [] as unknown[]),
  listPlans: vi.fn(async () => [] as unknown[]),
  listGroups: vi.fn(async () => [] as unknown[]),
  listExercises: vi.fn(async () => [] as unknown[]),
  listSessionLogs: vi.fn(async () => [] as unknown[]),
  listExerciseLogs: vi.fn(async () => [] as unknown[]),
  saveSessionLog: vi.fn(async (..._a: unknown[]) => ({ id: 'L1' })),
  saveExerciseLog: vi.fn(async (..._a: unknown[]) => ({})),
  deleteSessionMarks: vi.fn(async (..._a: unknown[]) => {}),
  getPlan: vi.fn(),
  respondInvite: vi.fn(async (..._a: unknown[]) => {}),
  exercisePhotoUrl: (p: string) => `https://fotos/${p}`,
  listMessages: vi.fn(async () => [{ id: 'm1', coach_id: 'k', client_id: 'u1', sender_id: 'k', session_log_id: null, body: 'Hola', created_at: '2027-01-05T09:00:00Z' }]),
  sendMessage: vi.fn(),
  watchMessages: vi.fn(() => () => {}),
  listClientsSessionLogs: vi.fn(async () => [] as unknown[]),
  sessionTitles: vi.fn(async () => new Map([['s1', 'Dedos máx']])),
  setTrainingConsent: vi.fn(async (..._a: unknown[]) => {}),
  setClimbLevel: vi.fn(async (..._a: unknown[]) => {}),
  listWallProblems: vi.fn(async () => [{ id: 'w1', name: 'Arista', grade: 6 }, { id: 'w2', name: 'Bola', grade: 9 }, { id: 'w3', name: 'Canto', grade: 7 }]),
}))
vi.mock('../data/training.ts', () => api)
vi.mock('../data/members.ts', () => ({
  listMembers: vi.fn(async () => [{ id: 'k', name: 'Kike' }, { id: 'u1', name: 'Yo' }]),
}))
const auth = vi.hoisted(() => ({ profile: {} as Record<string, unknown>, refreshProfile: vi.fn(async () => {}) }))
const ascents = vi.hoisted(() => ({ logAscent: vi.fn(async (..._a: unknown[]) => {}) }))
vi.mock('../data/ascents.ts', () => ascents)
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
  // Relee el perfil: un rol que le haya dado el admin vale sin cerrar sesión
  expect(auth.refreshProfile).toHaveBeenCalledTimes(1)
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

const press = { id: 'x', owner_id: null, name: 'Press banca', category: 'empuje', description: '', photo_path: null, video_url: null, measure: 'kg', is_test: false }

test('hacer la sesión de hoy: marca, esfuerzo y comentario', async () => {
  const user = userEvent.setup()
  api.listPlans.mockResolvedValue([plan])
  api.getPlan.mockResolvedValue(detail)
  api.listExercises.mockResolvedValue([press])
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Empezar sesión' }))
  const run = screen.getByRole('dialog', { name: 'Gimnasio' })
  expect(within(run).getByText('Serie 1 de 4')).toBeInTheDocument()
  await user.type(within(run).getByLabelText('Tu marca (kg)'), '22.5')
  // El esfuerzo solo se pregunta al terminar el ejercicio
  expect(within(run).queryByRole('group', { name: 'Esfuerzo del ejercicio' })).not.toBeInTheDocument()
  await user.click(within(run).getByRole('button', { name: 'He terminado el ejercicio' }))
  await user.click(within(within(run).getByRole('group', { name: 'Esfuerzo del ejercicio' })).getByRole('button', { name: '8' }))
  await user.click(within(run).getByRole('button', { name: 'Terminar' }))
  await user.click(within(within(run).getByRole('group', { name: 'Esfuerzo de la sesión' })).getByRole('button', { name: '7' }))
  await user.type(within(run).getByLabelText('Comentario para tu entrenador'), 'Bien')
  api.listSessionLogs.mockResolvedValue([{ id: 'L1', plan_id: 'p', plan_session_id: 's2', week: 1, scheduled_date: '2027-01-06', date: '2027-01-06', done: true, rpe: 7, comment: 'Bien' }])
  await user.click(within(run).getByRole('button', { name: 'Terminar sesión' }))
  expect(api.saveSessionLog).toHaveBeenCalledWith({ plan_id: 'p', plan_session_id: 's2', week: 1, scheduled_date: '2027-01-06',
    date: '2027-01-06', done: true, partial: false, rpe: 7, comment: 'Bien' }, undefined)
  expect(api.saveExerciseLog).toHaveBeenCalledWith({ session_log_id: 'L1', session_exercise_id: 'e1', exercise_id: 'x', date: '2027-01-06', value: 22.5, rpe: 8, note: '', sets_done: [] })
  expect(await screen.findByText(/hecha ✓ · esfuerzo 7\/10/)).toBeInTheDocument()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('mover una sesión a otro día avisa si quedan dos días de dedos seguidos', async () => {
  const user = userEvent.setup()
  api.listPlans.mockResolvedValue([plan])
  api.getPlan.mockResolvedValue({ ...detail, sessions: [...detail.sessions,
    { id: 's3', block_id: 'b', week: null, weekday: 2, position: 1, kind: 'dedos', title: 'Dedos res', notes: '' }] })
  api.listExercises.mockResolvedValue([press])
  renderPage()
  await screen.findByRole('heading', { name: 'Gimnasio' })
  expect(screen.queryByText(/Dedos dos días seguidos/)).not.toBeInTheDocument()
  api.listSessionLogs.mockResolvedValue([{ id: 'L2', plan_id: 'p', plan_session_id: 's1', week: 1, scheduled_date: '2027-01-04', date: '2027-01-05', done: false, rpe: null, comment: '' }])
  // el lunes (dedos) se mueve al martes; luego se mueve gimnasio y se comprueba el aviso
  await user.click(screen.getByRole('button', { name: 'Anterior' }))
  await user.click(screen.getByRole('button', { name: 'Anterior' }))
  await choose(user, 'Mover a', 'Mar 5 de enero')
  expect(api.saveSessionLog).toHaveBeenCalledWith({ plan_id: 'p', plan_session_id: 's1', week: 1, scheduled_date: '2027-01-04', date: '2027-01-05', done: false }, undefined)
  expect(await screen.findByText('Descanso')).toBeInTheDocument()
  expect(screen.getByRole('status')).toHaveTextContent('Dedos dos días seguidos (Mié 6 de enero)')
})

test('las marcas: tests máximos y la gráfica de un ejercicio', async () => {
  const user = userEvent.setup()
  api.listPlans.mockResolvedValue([plan])
  api.getPlan.mockResolvedValue(detail)
  api.listExercises.mockResolvedValue([press, { ...press, id: 't', name: 'Suspensión máxima', measure: 'kg', is_test: true }])
  api.listExerciseLogs.mockResolvedValue([
    { id: '1', exercise_id: 't', date: '2027-01-02', value: 20, rpe: 9, note: '' },
    { id: '2', exercise_id: 'x', date: '2027-01-01', value: 40, rpe: 8, note: '' },
    { id: '3', exercise_id: 'x', date: '2027-01-05', value: 45, rpe: 8, note: '' },
  ])
  renderPage()
  await user.click(await screen.findByRole('tab', { name: 'Marcas' }))
  expect(await screen.findByRole('list', { name: 'Tests máximos' })).toHaveTextContent('Suspensión máxima20 kg · 2 ene')
  await user.click(within(screen.getByRole('list', { name: 'Ejercicios con marcas' })).getByRole('button', { name: 'Press banca' }))
  const sheet = screen.getByRole('dialog', { name: 'Press banca' })
  expect(within(sheet).getByRole('img', { name: 'Evolución de Press banca' })).toBeInTheDocument()
  expect(sheet).toHaveTextContent('Última: 45 kg (5 ene) · mejor: 45 kg')
  await user.click(within(sheet).getByRole('button', { name: 'Cerrar' }))

  await user.click(screen.getByRole('button', { name: 'Suspensión máxima' }))
  await user.type(screen.getByLabelText('Marca de hoy'), '22')
  await user.click(screen.getByRole('button', { name: 'Apuntar marca' }))
  expect(api.saveExerciseLog).toHaveBeenCalledWith({ session_log_id: null, session_exercise_id: null, exercise_id: 't', date: '2027-01-06', value: 22, rpe: null, note: '' })
})

test('el cliente chatea con su entrenador', async () => {
  const user = userEvent.setup()
  api.listLinks.mockResolvedValue([{ coach_id: 'k', client_id: 'u1', status: 'activo', created_at: '' }])
  renderPage()
  await user.click(await screen.findByRole('tab', { name: 'Entrenador' }))
  expect(await screen.findByRole('region', { name: 'Chat con Kike' })).toHaveTextContent('Hola')
  expect(api.watchMessages).toHaveBeenCalledWith('k', 'u1', expect.any(Function))
})

test('el entrenador ve la actividad de sus clientes', async () => {
  auth.profile = { id: 'k', display_name: 'Kike', is_coach: true, is_self_coached: false }
  api.listLinks.mockResolvedValue([{ coach_id: 'k', client_id: 'u1', status: 'activo', created_at: '' }])
  api.listClientsSessionLogs.mockResolvedValue([
    { id: 'L1', client_id: 'u1', plan_id: 'p', plan_session_id: 's1', week: 1, scheduled_date: '2027-01-04', date: '2027-01-04', done: true, rpe: 7, comment: 'Bien' },
    { id: 'L2', client_id: 'u1', plan_id: 'p', plan_session_id: 's1', week: 2, scheduled_date: '2027-01-11', date: '2027-01-12', done: false, rpe: null, comment: '' },
  ])
  renderPage()
  const feed = await screen.findByRole('list', { name: 'Actividad' })
  expect(await within(feed).findByText('Dedos máx · 4 ene · esfuerzo 7/10')).toBeInTheDocument()
  expect(within(feed).getAllByRole('listitem')).toHaveLength(1)
  expect(within(feed).getByRole('link', { name: 'Yo' })).toHaveAttribute('href', '/entreno/clientes/u1')
})

test('al aceptar la invitación puede dar el permiso de datos, que va sin marcar', async () => {
  const user = userEvent.setup()
  api.listLinks.mockResolvedValue([{ coach_id: 'k', client_id: 'u1', status: 'invitado', created_at: '' }])
  renderPage()
  const invite = await screen.findByRole('region', { name: 'Invitaciones' })
  const box = within(invite).getByRole('checkbox', { name: /Acepto que Spraywall use mis entrenamientos de forma anónima/ })
  expect(box).not.toBeChecked()
  await user.click(box)
  await user.click(within(invite).getByRole('button', { name: 'Aceptar' }))
  expect(api.setTrainingConsent).toHaveBeenCalledWith('u1', true)
  expect(api.respondInvite).toHaveBeenCalledWith('k', true)
})

test('sin marcar la casilla no se da el permiso', async () => {
  const user = userEvent.setup()
  api.listLinks.mockResolvedValue([{ coach_id: 'k', client_id: 'u1', status: 'invitado', created_at: '' }])
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Aceptar' }))
  expect(api.respondInvite).toHaveBeenCalledWith('k', true)
  expect(api.setTrainingConsent).not.toHaveBeenCalled()
})

test('en una sesión de escalada, encadenar un bloque del muro lo apunta como ascensión y sube la marca', async () => {
  const user = userEvent.setup()
  api.listPlans.mockResolvedValue([plan])
  api.getPlan.mockResolvedValue({ ...detail, exercises: [{ ...detail.exercises[0], exercise_id: 'b4', sets: 4, reps: 4, load_kg: null,
    grade_min: 6, grade_max: 7, set_rest_s: 240 }] })
  api.listExercises.mockResolvedValue([{ ...press, id: 'b4', name: '4×4 en bloques', category: 'escalada', measure: 'grado' }])
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Empezar sesión' }))
  const wall = await screen.findByRole('region', { name: 'Bloques del muro' })
  // Solo los del rango 6B–6B+, de fácil a difícil
  expect(within(wall).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Arista 6BEncadenado', 'Canto 6B+Encadenado'])
  await user.click(within(wall).getAllByRole('button', { name: 'Encadenado' })[1]!)
  // La misma hoja que en el bloque: estrellas, intentos y su grado (propone el del bloque)
  expect(menuValue('Grado propuesto')).toBe('6B+')
  await user.click(screen.getByRole('button', { name: '4 estrellas' }))
  await user.click(screen.getByRole('button', { name: '3 intentos' }))
  await choose(user, 'Grado propuesto', '6C')
  await user.click(screen.getByRole('button', { name: 'Apuntar' }))
  expect(ascents.logAscent).toHaveBeenCalledWith({ problemId: 'w3', stars: 4, grade: 8, attempts: 3 })
  expect(await within(wall).findByText('Encadenado ✓')).toBeInTheDocument()
  expect(menuValue('Tu marca')).toBe('6C')
})

test('si falla al guardar, reintentar no duplica la sesión ni las marcas', async () => {
  const user = userEvent.setup()
  api.listPlans.mockResolvedValue([plan])
  api.getPlan.mockResolvedValue(detail)
  api.listExercises.mockResolvedValue([press])
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Empezar sesión' }))
  const run = screen.getByRole('dialog', { name: 'Gimnasio' })
  await user.type(within(run).getByLabelText('Tu marca (kg)'), '20')
  await user.click(within(run).getByRole('button', { name: 'Terminar' }))
  api.saveExerciseLog.mockRejectedValueOnce(new Error('red'))
  await user.click(within(run).getByRole('button', { name: 'Terminar sesión' }))
  expect(await within(run).findByRole('alert')).toHaveTextContent('No se pudo guardar la sesión')
  await user.click(within(run).getByRole('button', { name: 'Terminar sesión' }))
  // La segunda vez actualiza la misma sesión y rehace sus marcas
  expect(api.saveSessionLog).toHaveBeenLastCalledWith(expect.anything(), 'L1')
  expect(api.deleteSessionMarks).toHaveBeenCalledTimes(2)
  expect(api.deleteSessionMarks).toHaveBeenCalledWith('L1')
})

test('salir guardando deja la sesión a medias y se retoma con lo apuntado', async () => {
  const user = userEvent.setup()
  api.listPlans.mockResolvedValue([plan])
  api.getPlan.mockResolvedValue(detail)
  api.listExercises.mockResolvedValue([press])
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Empezar sesión' }))
  const run = screen.getByRole('dialog', { name: 'Gimnasio' })
  await user.type(within(run).getByLabelText('Tu marca (kg)'), '20')
  api.listSessionLogs.mockResolvedValue([{ id: 'L1', plan_id: 'p', plan_session_id: 's2', week: 1, scheduled_date: '2027-01-06', date: '2027-01-06', done: false, partial: true, rpe: null, comment: '' }])
  api.listExerciseLogs.mockResolvedValue([{ id: 'm', client_id: 'u1', session_log_id: 'L1', session_exercise_id: 'e1', exercise_id: 'x', date: '2027-01-06', value: 20, rpe: null, note: '' }])
  await user.click(within(run).getByRole('button', { name: 'Guardar y salir' }))
  expect(api.saveSessionLog).toHaveBeenLastCalledWith({ plan_id: 'p', plan_session_id: 's2', week: 1, scheduled_date: '2027-01-06',
    date: '2027-01-06', done: false, partial: true, rpe: null, comment: '' }, undefined)
  expect(api.saveExerciseLog).toHaveBeenLastCalledWith(expect.objectContaining({ session_log_id: 'L1', session_exercise_id: 'e1', value: 20 }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(await screen.findByText(/a medias/)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Continuar sesión' }))
  expect(within(screen.getByRole('dialog', { name: 'Gimnasio' })).getByLabelText('Tu marca (kg)')).toHaveValue(20)
})

test('la sesión sale por secciones, avisa del nivel y la ficha trae la evidencia', async () => {
  const user = userEvent.setup()
  auth.profile = { id: 'u1', display_name: 'Yo', is_coach: false, is_self_coached: false, climb_level: 'principiante' }
  api.listPlans.mockResolvedValue([plan])
  api.getPlan.mockResolvedValue({ ...detail, exercises: [
    { ...detail.exercises[0], id: 'e2', position: 0, exercise_id: 'camp', section: 'principal', sets: 3, sets_max: 5, reps: 8, reps_max: 10, ce_max: 12 },
    { ...detail.exercises[0], id: 'e3', position: 5, exercise_id: 'x', section: 'calentamiento' },
  ] })
  api.listExercises.mockResolvedValue([
    { id: 'x', owner_id: null, name: 'Press banca', category: 'empuje', description: '', photo_path: null, video_url: null, measure: 'kg', is_test: false, evidence: '', min_level: null },
    { id: 'camp', owner_id: null, name: 'Campus board', category: 'escalada', description: '', photo_path: null, video_url: null, measure: 'reps', is_test: false,
      evidence: 'Hay que tener buena base.', min_level: 'avanzado' },
  ])
  renderPage()
  await screen.findByRole('heading', { name: 'Gimnasio' })
  const names = screen.getAllByRole('listitem').map((li) => li.textContent ?? '')
  expect(names[0]).toContain('Calentamiento')
  expect(names[0]).toContain('Press banca')
  expect(names[1]).toContain('Campus board')
  expect(names[1]).toContain('3–5 × 8–10 · CE 8(12)')
  expect(screen.getByRole('status')).toHaveTextContent('Pide más nivel del que indicas (Campus board)')
  await user.click(screen.getByRole('button', { name: 'Campus board' }))
  expect(screen.getByRole('dialog', { name: 'Campus board' })).toHaveTextContent('Pensado para nivel avanzado o superior')
  expect(screen.getByRole('dialog', { name: 'Campus board' })).toHaveTextContent('Hay que tener buena base.')
})

test('cada uno indica su nivel', async () => {
  const user = userEvent.setup()
  auth.profile = { id: 'u1', display_name: 'Yo', is_coach: false, is_self_coached: true }
  renderPage()
  await screen.findByText(/Se usa para avisarte/)
  await choose(user, 'Mi nivel', 'Intermedio')
  expect(api.setClimbLevel).toHaveBeenCalledWith('u1', 'intermedio')
  expect(auth.refreshProfile).toHaveBeenCalled()
})

test('con carácter de esfuerzo se apunta cada serie', async () => {
  const user = userEvent.setup()
  api.listPlans.mockResolvedValue([plan])
  api.getPlan.mockResolvedValue({ ...detail, exercises: [{ ...detail.exercises[0], sets: 2, reps: 8, ce_max: 12 }] })
  api.listExercises.mockResolvedValue([press])
  api.listSessionLogs.mockResolvedValue([])
  api.listExerciseLogs.mockResolvedValue([])
  api.saveSessionLog.mockResolvedValue({ id: 'L1' })
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Empezar sesión' }))
  const run = screen.getByRole('dialog', { name: 'Gimnasio' })
  await user.type(within(run).getByLabelText('Serie 1: hechas'), '8')
  await user.type(within(run).getByLabelText('Serie 1: posibles'), '12')
  await user.type(within(run).getByLabelText('Serie 2: hechas'), '7')
  await user.click(within(run).getByRole('button', { name: 'Guardar y salir' }))
  expect(api.saveExerciseLog).toHaveBeenCalledWith(expect.objectContaining({ sets_done: [{ d: 8, p: 12 }, { d: 7, p: null }] }))
})
