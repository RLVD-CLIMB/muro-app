import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useNavigate } from 'react-router'
import { setCacheOwner } from '../data/offlineCache.ts'
import { menuValue } from '../test/menu.ts'

const api = vi.hoisted(() => ({
  listLinks: vi.fn(async () => [] as unknown[]),
  listPlans: vi.fn(async () => [] as unknown[]),
  listGroups: vi.fn(async () => [] as unknown[]),
  clientLevels: vi.fn(async () => new Map()),
  listExercises: vi.fn(async () => [] as unknown[]),
  listSessionLogs: vi.fn(async () => [] as unknown[]),
  listExerciseLogs: vi.fn(async () => [] as unknown[]),
  saveSessionLog: vi.fn(async (..._a: unknown[]) => ({ id: 'L1' })),
  saveDoneSession: vi.fn(async (..._a: unknown[]) => ({ id: 'L1' })),
  saveExerciseLog: vi.fn(async (..._a: unknown[]) => ({})),
  saveSession: vi.fn(async (..._a: unknown[]) => ({ id: 'n' })),
  saveBlock: vi.fn(async (..._a: unknown[]) => ({ id: 'n' })),
  deleteSession: vi.fn(async (..._a: unknown[]) => ({ id: 'n' })),
  saveSessionExercise: vi.fn(async (..._a: unknown[]) => ({ id: 'n' })),
  deleteSessionMarks: vi.fn(async (..._a: unknown[]) => {}),
  getPlan: vi.fn(),
  listPlanBlocks: vi.fn(async () => [] as unknown[]),
  listWeekKinds: vi.fn(async () => [] as unknown[]),
  removeFromGroup: vi.fn(async (..._a: unknown[]) => {}),
  respondInvite: vi.fn(async (..._a: unknown[]) => {}),
  exercisePhotoUrl: (p: string) => `https://fotos/${p}`,
  listClimbLogs: vi.fn(async () => [] as unknown[]),
  getAthlete: vi.fn(async () => null as unknown),
  saveAthlete: vi.fn(async (..._a: unknown[]) => {}),
  deleteSessionExercise: vi.fn(async (..._a: unknown[]) => {}),
  savePlan: vi.fn(async (..._a: unknown[]) => ({ id: 'nuevo' })),
  deletePlan: vi.fn(async (..._a: unknown[]) => {}),
  deleteBlock: vi.fn(async (..._a: unknown[]) => {}),
  listClientsSessionLogs: vi.fn(async () => [] as unknown[]),
  sessionTitles: vi.fn(async () => new Map([['s1', 'Dedos máx']])),
  setTrainingConsent: vi.fn(async (..._a: unknown[]) => {}),
  inviteClient: vi.fn(async (..._a: unknown[]) => {}),
  copyPlan: vi.fn(async (..._a: unknown[]) => 'copia'),
  listWallProblems: vi.fn(async () => [{ id: 'w1', name: 'Arista', grade: 6 }, { id: 'w2', name: 'Bola', grade: 9 }, { id: 'w3', name: 'Canto', grade: 7 }]),
}))
vi.mock('../data/questionnaires.ts', () => ({ listRequests: vi.fn(async () => []), listQuestionnaires: vi.fn(async () => []) }))
vi.mock('../data/training.ts', () => api)
type Sent = { id: string; coach_id: string; client_id: string; files: { meta: unknown }[]; state: string; why?: string }
const box = vi.hoisted(() => {
  const cbs = new Set<(m?: unknown) => void>(), b = {
    items: [] as Sent[], add: vi.fn((o: Sent) => { b.items.push(o) }), list: () => b.items, tell: (m?: unknown) => cbs.forEach((f) => f(m)),
    subscribe: (f: (m?: unknown) => void) => { cbs.add(f); return () => { cbs.delete(f) } },
  }
  return b
})
const chat = vi.hoisted(() => ({
  listUnread: vi.fn(async () => [] as unknown[]), listLastMessages: vi.fn(async () => [] as unknown[]), listAllReads: vi.fn(async () => [] as unknown[]), watchInbox: vi.fn((_cb: () => void) => () => {}), outbox: vi.fn(async (_me: string) => box as unknown), sendMessage: vi.fn(async (..._a: unknown[]) => {}),
}))
vi.mock('../data/chat.ts', () => chat)
vi.mock('../data/chatMedia.ts', () => ({ prepareChatFile: async (f: File) => ({ blob: f, meta: { kind: 'video' }, cut: { from: 0, to: 60 } }) }))
// La conversación tiene sus pruebas: aquí, a quién abre y cómo
vi.mock('./chat/Conversation.tsx', () => ({ Conversation: ({ coachId, clientId, name, readOnly, exercises, onBack }: { coachId: string; clientId: string; name: string; readOnly?: boolean; exercises?: { name: string; detail?: string; text?: string }[]; onBack: () => void }) => (
  <section aria-label={`Conversación con ${name}`}>{`${coachId} ${clientId}${readOnly ? ' solo leer' : ''}`}<ul aria-label="Los de hoy">{exercises?.map((x) => <li key={x.name}>{[x.name, x.detail, x.text].join('|')}</li>)}</ul><button type="button" onClick={onBack}>Volver</button></section>
) }))
vi.mock('../data/community.ts', () => ({ listClimbs: vi.fn(async () => []) }))
const members = vi.hoisted(() => ({ listMembers: vi.fn(async () => [{ id: 'k', name: 'Coach' }, { id: 'u1', name: 'Yo' }]) }))
vi.mock('../data/members.ts', () => members)
const auth = vi.hoisted(() => ({ profile: {} as Record<string, unknown>, refreshProfile: vi.fn(async () => {}) }))
const ascents = vi.hoisted(() => ({ logAscent: vi.fn(async (..._a: unknown[]) => {}) }))
vi.mock('../data/ascents.ts', () => ascents)
vi.mock('../problems/doneResult.ts', () => ({ doneResult: async () => ({ points: 0, lines: [] }) }))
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
  localStorage.clear()
  box.items = []
  URL.createObjectURL = vi.fn(() => 'blob:x')
  URL.revokeObjectURL = vi.fn()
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
  expect(invite).toHaveTextContent('Coach quiere entrenarte')
  await user.click(within(invite).getByRole('button', { name: 'Aceptar' }))
  expect(api.respondInvite).toHaveBeenCalledWith('k', true)
})

test('el cliente ve su plan en agenda y en calendario, y abre un día', async () => {
  const user = userEvent.setup()
  api.listPlans.mockResolvedValue([plan])
  api.getPlan.mockResolvedValue(detail)
  api.listExercises.mockResolvedValue([{ id: 'x', owner_id: null, name: 'Press banca', category: 'empuje', description: 'Compensatorio',
    photo_path: null, video_url: null, measure: 'kg', is_test: false }])
  renderPage()
  await user.click(await screen.findByRole('tab', { name: 'Plan' }))
  expect(await screen.findByText('4 semanas · 4 ene – 31 ene')).toBeInTheDocument()
  expect(screen.getByRole('figure', { name: 'Horas de entreno por semana' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Agenda' })).toHaveAttribute('aria-pressed', 'true')
  const week = screen.getByRole('region', { name: 'Esta semana' })
  expect(within(week).getAllByRole('button').map((x) => x.getAttribute('aria-label'))).toEqual(['Lun 4 de enero: Dedos máx', 'Mié 6 de enero: Gimnasio'])

  await user.click(screen.getByRole('button', { name: 'Calendario' }))
  expect(screen.getAllByRole('button', { name: /: Dedos máx/ })).toHaveLength(4)
  expect(within(screen.getByRole('region', { name: 'Esta semana' })).getAllByRole('button')).toHaveLength(7)

  await user.click(screen.getByRole('button', { name: 'Mié 6 de enero: Gimnasio' }))
  expect(screen.getByRole('heading', { name: 'Gimnasio' })).toBeInTheDocument()
  expect(screen.getByText(/^Mié 6 de enero/)).toBeInTheDocument()
  expect(screen.getByText('4 × 6 · 20 kg · descanso 1′30″')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: /Press banca/ }))
  expect(screen.getByRole('dialog', { name: 'Press banca' })).toHaveTextContent('Compensatorio')
  await user.click(screen.getByRole('button', { name: 'Cerrar' }))
  await user.click(screen.getByRole('button', { name: 'Tu plan' }))

  await user.click(screen.getByRole('button', { name: '4 semanas después' }))
  expect(screen.getByText('4 semanas · 1 feb – 28 feb')).toBeInTheDocument()
})

test('el entrenador tiene clientes, mensajes y planes', async () => {
  auth.profile = { id: 'k', display_name: 'Coach', is_coach: true, is_self_coached: false }
  renderPage()
  const tabs = await screen.findAllByRole('tab')
  expect(tabs.map((t) => t.textContent)).toEqual(['Hoy', 'Clientes', 'Mensajes', 'Planes'])
})

const press = { id: 'x', owner_id: null, name: 'Press banca', category: 'empuje', description: '', photo_path: null, video_url: null, measure: 'kg', is_test: false }

/** Da por terminado el ejercicio en pantalla y despliega los detalles de su hoja. */
async function endExercise(user: ReturnType<typeof userEvent.setup>, run: HTMLElement) {
  await user.click(within(run).getByRole('button', { name: 'Cómo se hace' }))
  await user.click(within(run).getByRole('button', { name: 'Dar por terminado' }))
  await user.click(within(run).getByRole('button', { name: 'Apuntar más detalles' }))
}
/** Escribe la marca: los kilos del plan ya salen puestos. */
async function mark(user: ReturnType<typeof userEvent.setup>, run: HTMLElement, kg: string) {
  await user.clear(within(run).getByLabelText('Tu marca (kg)'))
  await user.type(within(run).getByLabelText('Tu marca (kg)'), kg)
}

test('hacer la sesión de hoy: marca, esfuerzo y comentario', async () => {
  const user = userEvent.setup()
  api.listPlans.mockResolvedValue([plan])
  api.getPlan.mockResolvedValue(detail)
  api.listExercises.mockResolvedValue([press])
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Empezar' }))
  const run = screen.getByRole('dialog', { name: 'Gimnasio' })
  expect(within(run).getByText('Serie 1 de 4')).toBeInTheDocument()
  expect(within(run).getByText('20 kg · 6 repeticiones')).toBeInTheDocument()
  // El esfuerzo solo se pregunta al terminar el ejercicio
  expect(within(run).queryByRole('group', { name: 'Qué tal ha ido el ejercicio' })).not.toBeInTheDocument()
  await endExercise(user, run)
  expect(within(run).getByLabelText('Tu marca (kg)')).toHaveValue(20) // los del plan
  await mark(user, run, '22.5')
  await user.click(within(within(run).getByRole('group', { name: 'Esfuerzo del ejercicio' })).getByRole('button', { name: '8' }))
  await user.click(within(run).getByRole('button', { name: 'Terminar' }))
  // La sesión entera ya viene elegida, con la media de los ejercicios
  expect(within(within(run).getByRole('group', { name: 'Esfuerzo de la sesión' })).getByRole('button', { name: /Justo/ })).toHaveAttribute('aria-pressed', 'true')
  await user.type(within(run).getByLabelText('Comentario'), 'Bien')
  api.listSessionLogs.mockResolvedValue([{ id: 'L1', plan_id: 'p', plan_session_id: 's2', week: 1, scheduled_date: '2027-01-06', date: '2027-01-06', done: true, rpe: 7, comment: 'Bien' }])
  await user.click(within(run).getByRole('button', { name: 'Guardar' }))
  expect(api.saveDoneSession).toHaveBeenCalledWith({ plan_id: 'p', plan_session_id: 's2', week: 1, scheduled_date: '2027-01-06',
    date: '2027-01-06', done: true, partial: false, rpe: 7, comment: 'Bien' })
  expect(api.saveExerciseLog).toHaveBeenCalledWith({ id: expect.any(String), session_log_id: 'L1', session_exercise_id: 'e1', exercise_id: 'x', date: '2027-01-06', value: 22.5, rpe: 8, note: '', sets_done: [] })
  expect(await screen.findByText('Hecha ✓ · justo')).toBeInTheDocument()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('mover una sesión a otro día avisa si quedan dos días de dedos seguidos', async () => {
  const user = userEvent.setup()
  api.listPlans.mockResolvedValue([plan])
  api.getPlan.mockResolvedValue({ ...detail, sessions: [...detail.sessions,
    { id: 's3', block_id: 'b', week: null, weekday: 2, position: 1, kind: 'dedos', title: 'Dedos res', notes: '' }] })
  api.listExercises.mockResolvedValue([press])
  renderPage()
  await user.click(await screen.findByRole('tab', { name: 'Plan' }))
  await user.click(await screen.findByRole('button', { name: 'Lun 4 de enero: Dedos máx' }))
  expect(screen.queryByText(/Dedos dos días seguidos/)).not.toBeInTheDocument()
  api.listSessionLogs.mockResolvedValue([{ id: 'L2', plan_id: 'p', plan_session_id: 's1', week: 1, scheduled_date: '2027-01-04', date: '2027-01-05', done: false, rpe: null, comment: '' }])
  // el lunes (dedos) se mueve al martes; luego se mueve gimnasio y se comprueba el aviso
  await user.click(screen.getByRole('button', { name: 'Mover a otro día' }))
  await user.click(screen.getByRole('button', { name: 'Martes 5' }))
  await user.click(screen.getByRole('button', { name: 'Mover al martes 5' }))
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
  const marks = await screen.findByRole('list', { name: 'Marcas apuntadas' })
  expect(marks).toHaveTextContent('Suspensión máximaEmpezaste en 20 kg20 kg')
  expect(marks).toHaveTextContent('Press bancaEmpezaste en 40 kg45 kg')
  await user.click(within(marks).getByRole('button', { name: /Press banca/ }))
  const sheet = screen.getByRole('dialog', { name: 'Press banca' })
  expect(within(sheet).getByRole('img', { name: 'Evolución de Press banca' })).toBeInTheDocument()
  expect(sheet).toHaveTextContent('Última: 45 kg (5 ene) · mejor: 45 kg')
  await user.click(within(sheet).getByRole('button', { name: 'Cerrar' }))

  await user.click(screen.getByRole('button', { name: '+ Apuntar un test' }))
  await user.click(within(screen.getByRole('dialog', { name: 'Apuntar un test' })).getByRole('button', { name: 'Suspensión máxima' }))
  await user.type(screen.getByLabelText('Marca de hoy'), '22')
  await user.selectOptions(screen.getByLabelText('Canto (mm)'), '30')
  await user.click(screen.getByRole('button', { name: 'Apuntar marca' }))
  expect(api.saveExerciseLog).toHaveBeenCalledWith({ session_log_id: null, session_exercise_id: null, exercise_id: 't', date: '2027-01-06', value: 22, rpe: null, note: '', edge_mm: 30 })
})

const link = (coach_id: string, client_id: string, status = 'activo') => ({ coach_id, client_id, status, created_at: '' })
const said = (coach_id: string, client_id: string, sender_id: string, body: string, x = {}) => ({
  id: `${coach_id}${client_id}${body.slice(0, 9)}`, coach_id, client_id, sender_id, session_log_id: null, body, attachments: [], created_at: '2027-01-05T09:00:00Z',
  reply_to: null, at_second: null, edited_at: null, deleted_at: null, coach_reaction: null, client_reaction: null, ...x,
})

test('con un entrenador, «Chat» abre la conversación y la flecha vuelve a donde estaba', async () => {
  const user = userEvent.setup()
  api.listLinks.mockResolvedValue([link('k', 'u1')])
  renderPage()
  await user.click(await screen.findByRole('tab', { name: 'Marcas' }))
  await user.click(await screen.findByRole('tab', { name: 'Chat' }))
  expect(screen.getByRole('region', { name: 'Conversación con Coach' })).toHaveTextContent('k u1')
  // A pantalla completa: sin la barra de pestañas detrás
  expect(screen.queryByRole('tab')).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Volver' }))
  expect(screen.getByRole('tab', { name: 'Marcas' })).toHaveAttribute('aria-selected', 'true')
})

test('con dos entrenadores, primero la lista', async () => {
  const user = userEvent.setup()
  api.listLinks.mockResolvedValue([link('k', 'u1'), link('k2', 'u1')])
  members.listMembers.mockResolvedValueOnce([{ id: 'k', name: 'Coach' }, { id: 'k2', name: 'Berta' }, { id: 'u1', name: 'Yo' }])
  chat.listLastMessages.mockResolvedValue([said('k2', 'u1', 'k2', 'Mañana dedos')])
  renderPage()
  await user.click(await screen.findByRole('tab', { name: 'Chat' }))
  const list = screen.getByRole('list', { name: 'Conversaciones' })
  await waitFor(() => expect(within(list).getAllByRole('link').map((x) => x.textContent)).toEqual([expect.stringMatching(/^BEBerta.*Mañana dedos$/), expect.stringMatching(/^COCoachSin mensajes$/)]))
  await user.click(within(list).getByRole('link', { name: /Berta/ }))
  expect(screen.getByRole('region', { name: 'Conversación con Berta' })).toHaveTextContent('k2 u1')
})

test('quien ya no tiene entrenador conserva el chat para leer, si llegaron a escribirse', async () => {
  const user = userEvent.setup()
  auth.profile = { id: 'u1', display_name: 'Yo', is_coach: false, is_self_coached: true }
  api.listPlans.mockResolvedValue([{ ...plan, owner_id: 'u1' }])
  api.getPlan.mockResolvedValue(detail)
  api.listLinks.mockResolvedValue([link('k', 'u1', 'terminado')])
  const view = renderPage()
  await waitFor(() => expect(chat.listLastMessages).toHaveBeenCalled())
  expect(screen.queryByRole('tab', { name: 'Chat' })).toBeNull()
  view.unmount()
  chat.listLastMessages.mockResolvedValue([said('k', 'u1', 'k', 'Suerte')])
  renderPage()
  await user.click(await screen.findByRole('tab', { name: 'Chat' }))
  expect(screen.getByRole('region', { name: 'Conversación con Coach' })).toHaveTextContent('solo leer')
})

test('«Mensajes» del entrenador: lo último primero, sin leer con su número y quien ya no entrena, terminado', async () => {
  const user = userEvent.setup()
  auth.profile = { id: 'k', display_name: 'Coach', is_coach: true, is_self_coached: false }
  api.listLinks.mockResolvedValue([link('k', 'a'), link('k', 'b'), link('k', 'c', 'terminado'), link('k', 'd', 'terminado'), link('k', 'e', 'invitado')])
  members.listMembers.mockResolvedValueOnce([['k', 'Coach'], ['a', 'Ana'], ['b', 'Íñigo'], ['c', 'Carla'], ['d', 'David'], ['e', 'Eva']].map(([id, name]) => ({ id: id!, name: name! })))
  const waiting = said('k', 'b', 'b', '', { attachments: [{ path: 'x', kind: 'video' }], created_at: '2027-01-06T09:00:00Z' })
  chat.listLastMessages.mockResolvedValue([waiting, said('k', 'a', 'k', 'x'.repeat(300)), said('k', 'c', 'c', 'Gracias por todo', { created_at: '2026-12-01T09:00:00Z' })])
  // Dos mensajes de la misma persona: la pestaña cuenta personas, y su fila, mensajes
  chat.listUnread.mockResolvedValue([waiting, { ...waiting, id: 'otro' }])
  renderPage()
  expect(within(await screen.findByRole('tab', { name: /Mensajes/ })).getByLabelText('1 sin leer')).toBeInTheDocument()
  await user.click(screen.getByRole('tab', { name: /Mensajes/ }))
  expect(screen.getByText('1 persona espera respuesta')).toBeInTheDocument()
  const list = screen.getByRole('list', { name: 'Conversaciones' })
  await waitFor(() => expect(within(list).getAllByRole('link')).toHaveLength(3))
  const [first, second, third] = within(list).getAllByRole('link')
  expect(first).toHaveTextContent(/Íñigo.*Vídeo/)
  expect(first).toHaveAttribute('href', '/entreno/clientes/b?ver=chat')
  expect(within(first!).getByLabelText('2 sin leer')).toBeInTheDocument()
  expect(second).toHaveTextContent('Ana')
  expect(third).toHaveTextContent(/Carla.*Terminado/)
  // Se busca sin acentos
  await user.type(screen.getByRole('searchbox', { name: 'Buscar' }), 'inigo')
  expect(within(list).getAllByRole('link')).toHaveLength(1)
})

test('«Ejercicios» del entrenador está dentro de Planes, y la dirección de antes sigue valiendo', async () => {
  const user = userEvent.setup()
  auth.profile = { id: 'k', display_name: 'Coach', is_coach: true, is_self_coached: false }
  api.listLinks.mockResolvedValue([])
  render(<MemoryRouter initialEntries={['/entreno?tab=biblioteca']}><TrainingPage today="2027-01-06" /></MemoryRouter>)
  expect(await screen.findByRole('region', { name: 'Biblioteca' })).toBeInTheDocument()
  expect(screen.getByRole('tab', { name: 'Planes' })).toHaveAttribute('aria-selected', 'true')
  await user.click(screen.getByRole('button', { name: 'Plantillas' }))
  expect(screen.queryByRole('region', { name: 'Biblioteca' })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Ejercicios' }))
  expect(await screen.findByRole('region', { name: 'Biblioteca' })).toBeInTheDocument()
})

test('el «Hoy» del entrenador junta lo que pide atención y deja quitarlo', async () => {
  const user = userEvent.setup()
  localStorage.clear()
  auth.profile = { id: 'k', display_name: 'Coach', is_coach: true, is_self_coached: false }
  api.listLinks.mockResolvedValue([{ coach_id: 'k', client_id: 'u1', status: 'activo', created_at: '' }])
  api.listPlans.mockResolvedValue([plan])
  api.getPlan.mockResolvedValue(detail)
  api.listClientsSessionLogs.mockResolvedValue([
    { id: 'L1', client_id: 'u1', plan_id: 'p', plan_session_id: 's1', week: 1, scheduled_date: '2027-01-04', date: '2027-01-04', done: true, rpe: 9, comment: '' },
  ])
  renderPage()
  await user.click(await screen.findByRole('link', { name: /Esfuerzo alto y molestias/ }))
  const list = screen.getByRole('list', { name: 'Esfuerzo alto y molestias' })
  expect(await within(list).findByRole('link', { name: 'Ver sesión' })).toHaveAttribute('href', '/entreno/clientes/u1?ver=sesiones')
  await user.click(within(list).getByRole('button', { name: 'Visto: quitar a Yo de la lista' }))
  expect(screen.getByText('✓ Nada pendiente aquí.')).toBeInTheDocument()
})

test('«Asignar el siguiente» lleva a Planes con esa persona puesta, y al asignarlo deja de avisar', async () => {
  const user = userEvent.setup()
  localStorage.clear()
  auth.profile = { id: 'k', display_name: 'Coach', is_coach: true, is_self_coached: false }
  api.listLinks.mockResolvedValue([{ coach_id: 'k', client_id: 'u1', status: 'activo', created_at: '' }])
  api.listPlans.mockResolvedValue([plan])
  // Una sola semana: acaba el domingo 10
  api.getPlan.mockResolvedValue({ ...detail, blocks: [{ ...detail.blocks[0], weeks: 1 }] })
  api.listPlanBlocks.mockResolvedValue([{ ...detail.blocks[0], weeks: 1, plan_id: 'p' }])
  api.listClientsSessionLogs.mockResolvedValue([])
  renderPage()
  await user.click(await screen.findByRole('link', { name: /Planes que se acaban.*Yo/ }))
  await user.click(await screen.findByRole('link', { name: 'Asignar el siguiente' }))
  const sheet = within(await screen.findByRole('dialog', { name: 'Asignar un plan a Yo' }))
  await user.click(sheet.getByRole('button', { name: /Aguantar más/ }))
  // Ya tiene el siguiente
  api.listPlans.mockResolvedValue([plan, { ...plan, id: 'p2', start_date: '2027-01-11' }])
  api.listPlanBlocks.mockResolvedValue([{ ...detail.blocks[0], weeks: 1, plan_id: 'p' }, { ...detail.blocks[0], weeks: 4, plan_id: 'p2' }])
  await user.click(sheet.getByRole('button', { name: 'Asignar a Yo' }))
  await waitFor(() => expect(api.copyPlan).toHaveBeenCalledWith('nuevo', { client: 'u1' }, '2027-01-11'))
  await user.click(await screen.findByRole('tab', { name: 'Hoy' }))
  expect(await screen.findByRole('link', { name: /Planes que se acaban.*Nada pendiente/ })).toBeInTheDocument()
})

test('desde Clientes, la selección llega a la misma hoja', async () => {
  const user = userEvent.setup()
  auth.profile = { id: 'k', display_name: 'Coach', is_coach: true, is_self_coached: false }
  api.listLinks.mockResolvedValue([{ coach_id: 'k', client_id: 'u1', status: 'activo', created_at: '' }])
  api.listPlans.mockResolvedValue([plan])
  api.getPlan.mockResolvedValue(detail)
  renderPage()
  await user.click(await screen.findByRole('tab', { name: 'Clientes' }))
  await user.click(await screen.findByRole('button', { name: 'Seleccionar' }))
  await user.click(screen.getByRole('button', { name: /^.*Yo/, pressed: false }))
  await user.click(screen.getByRole('button', { name: 'Opciones' }))
  await user.click(screen.getByRole('button', { name: 'Asignar plan' }))
  expect(await screen.findByRole('dialog', { name: 'Asignar un plan a Yo' })).toBeInTheDocument()
})

test('al invitar no sale la lista de miembros: se busca por nombre, desde tres letras', async () => {
  const user = userEvent.setup()
  auth.profile = { id: 'k', display_name: 'Coach', is_coach: true, is_self_coached: false }
  api.listLinks.mockResolvedValue([])
  api.listPlans.mockResolvedValue([])
  members.listMembers.mockResolvedValueOnce([{ id: 'k', name: 'Coach' }, { id: 'u1', name: 'Íñigo' }, { id: 'u2', name: 'Marta' }])
  renderPage()
  await user.click(await screen.findByRole('tab', { name: 'Clientes' }))
  await user.click(await screen.findByRole('button', { name: 'Añadir' }))
  await user.click(screen.getByRole('button', { name: 'Cliente' }))
  const sheet = screen.getByRole('dialog', { name: 'Invitar cliente' })
  expect(within(sheet).queryByRole('listitem')).toBeNull()
  const search = within(sheet).getByRole('searchbox', { name: 'Buscar por nombre' })
  await user.type(search, 'in')
  expect(within(sheet).queryByRole('listitem')).toBeNull()
  await user.type(search, 'i')
  expect(within(sheet).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['ÍÍñigoInvitar'])
})

const sinRespuesta = { id: 'u1', display_name: 'Yo', is_coach: false, is_self_coached: false, training_consent_at: null, training_consent_asked_at: null }

test.each([['Aceptar', true], ['Rechazar', false]])('la primera vez en Entreno se pide el permiso de datos: %s', async (button, on) => {
  const user = userEvent.setup()
  auth.profile = { ...sinRespuesta, is_self_coached: true }
  renderPage()
  const banner = await screen.findByRole('dialog', { name: 'Tus datos de entreno' })
  expect(banner).toHaveTextContent('Acepto que Spraywall use mis entrenamientos de forma anónima')
  expect(within(banner).getByRole('link', { name: 'Política de privacidad' })).toHaveAttribute('href', '/privacidad.html#entreno')
  await user.click(within(banner).getByRole('button', { name: button }))
  expect(api.setTrainingConsent).toHaveBeenCalledWith('u1', on)
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('el permiso se pide al recibir la invitación de un entrenador', async () => {
  auth.profile = { ...sinRespuesta }
  api.listLinks.mockResolvedValue([{ coach_id: 'k', client_id: 'u1', status: 'invitado', created_at: '' }])
  renderPage()
  expect(await screen.findByRole('dialog', { name: 'Tus datos de entreno' })).toBeInTheDocument()
})

test('al entrenador se le pide permiso también para los planes que prepara', async () => {
  auth.profile = { ...sinRespuesta, is_coach: true }
  api.listLinks.mockResolvedValue([])
  api.listPlans.mockResolvedValue([])
  renderPage()
  const banner = await screen.findByRole('dialog', { name: 'Tus datos de entreno' })
  expect(banner).toHaveTextContent('los planes y ejercicios que preparo')
})

test('sin acceso al entreno no se pide el permiso', async () => {
  auth.profile = { ...sinRespuesta }
  api.listLinks.mockResolvedValue([])
  api.listPlans.mockResolvedValue([])
  renderPage()
  await screen.findByRole('heading', { name: 'Entrena con un plan' })
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('quien ya contestó no vuelve a ver el permiso, ni al recibir una invitación', async () => {
  auth.profile = { ...sinRespuesta, training_consent_asked_at: '2027-01-01T00:00:00Z' }
  api.listLinks.mockResolvedValue([{ coach_id: 'k', client_id: 'u1', status: 'invitado', created_at: '' }])
  renderPage()
  await screen.findByRole('region', { name: 'Invitaciones' })
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.queryByRole('checkbox')).toBeNull()
})

const twoExercises = { ...detail, exercises: [detail.exercises[0]!, { ...detail.exercises[0]!, id: 'e2', position: 1, exercise_id: 'pla', load_kg: null, reps: null, work_s: 30 }] }
const plancha = { ...press, id: 'pla', name: 'Plancha', category: 'core', measure: 'segundos' }
const old = (id: string, exercise_id: string, value: number) => ({ id, client_id: 'u1', session_log_id: 'otra', session_exercise_id: null, exercise_id, date: '2027-01-01', value, rpe: 7, note: '' })

test('el final enseña lo mejorado y la semana, y la caja pregunta por molestias', async () => {
  const user = userEvent.setup()
  training()
  api.getPlan.mockResolvedValue(twoExercises)
  api.listExercises.mockResolvedValue([press, plancha])
  api.listExerciseLogs.mockResolvedValue([old('m1', 'x', 17.5), old('m2', 'pla', 40)])
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Empezar' }))
  const run = screen.getByRole('dialog', { name: 'Gimnasio' })
  await user.click(within(run).getByRole('button', { name: 'Cómo se hace' }))
  await user.click(within(run).getByRole('button', { name: 'Dar por terminado' }))
  const ask = within(run).getByRole('dialog', { name: 'Press banca, hecho' })
  expect(within(ask).getByRole('button', { name: 'Elige qué tal ha ido' })).toBeDisabled()
  expect(run).toHaveTextContent('LuegoPlancha30 segundos')
  await user.click(within(ask).getByRole('button', { name: /Muy duro/ }))
  await user.click(within(ask).getByRole('button', { name: 'Siguiente ejercicio' }))
  await user.click(within(run).getByRole('button', { name: 'Cómo se hace' }))
  await user.click(within(run).getByRole('button', { name: 'Dar por terminado' }))
  await user.click(within(run).getByRole('button', { name: /Como debía/ }))
  await user.click(within(run).getByRole('button', { name: 'Terminar' }))
  const end = within(run).getByRole('dialog', { name: '¡Hecho!' })
  expect(within(end).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Press bancaAhora, 20\u00a0kg+2,5\u00a0kg', 'Esta semana1 de 2 sesiones'])
  // Duro y justo: en empate, el más duro
  expect(within(end).getByRole('button', { name: /Muy duro/ })).toHaveAttribute('aria-pressed', 'true')
  expect(within(end).getByLabelText('Comentario')).toHaveAttribute('placeholder', '¿Alguna molestia? Cuéntaselo a tu entrenador')
  // La flecha vuelve al último ejercicio; la X guarda la sesión como hecha
  await user.click(within(end).getByRole('button', { name: 'Volver al último ejercicio' }))
  expect(within(run).getByRole('dialog', { name: 'Plancha, hecho' })).toBeInTheDocument()
  await user.click(within(run).getByRole('button', { name: 'Terminar' }))
  await user.click(within(run).getByRole('button', { name: 'Cerrar' }))
  expect(api.saveDoneSession).toHaveBeenCalledWith(expect.objectContaining({ done: true, partial: false, rpe: 9 }))
})

test('una sesión sin ejercicios pide cómo ha ido antes de guardar', async () => {
  const user = userEvent.setup()
  training()
  api.getPlan.mockResolvedValue({ ...detail, exercises: [] })
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Marcar como hecha' }))
  expect(screen.getByRole('button', { name: 'Elige cómo ha ido' })).toBeDisabled()
  expect(screen.queryByRole('button', { name: 'Volver al último ejercicio' })).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: /Fácil/ }))
  await user.click(screen.getByRole('button', { name: 'Guardar' }))
  expect(api.saveDoneSession).toHaveBeenCalledWith(expect.objectContaining({ done: true, rpe: 5 }))
})

test('con un rango de series, «Fácil» ofrece otra y después vuelve a preguntar', async () => {
  const user = userEvent.setup()
  training()
  api.getPlan.mockResolvedValue({ ...detail, exercises: [{ ...detail.exercises[0], sets: 1, sets_max: 2, set_rest_s: null }] })
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Empezar' }))
  const run = screen.getByRole('dialog', { name: 'Gimnasio' })
  const begin = async () => { await user.click(await within(run).findByRole('button', { name: 'Empezar ya' })); await user.click(await within(run).findByRole('button', { name: '✓ Serie hecha' })) }
  await user.click(within(run).getByRole('button', { name: '▷ Empezar' }))
  await begin()
  await user.click(within(run).getByRole('button', { name: /Haz otra/ }))
  await user.click(within(run).getByRole('button', { name: 'Hacer otra serie' }))
  await begin()
  const ask = within(run).getByRole('dialog', { name: 'Press banca, hecho' })
  expect(ask).toHaveTextContent('Press banca, 2 series')
  expect(within(ask).getByRole('button', { name: 'Elige qué tal ha ido' })).toBeDisabled()
  await user.click(within(ask).getByRole('button', { name: /Me sobraba/ })) // ya no quedan más series
  expect(within(ask).getByRole('button', { name: 'Terminar' })).toBeEnabled()
})

test('un borrador guardado con la versión anterior se sigue abriendo', async () => {
  const user = userEvent.setup()
  training()
  localStorage.setItem('spraywall-sesion:s2:1', JSON.stringify({ at: Date.now(), i: 0, entries: { e1: { value: '21', rpe: 7, note: '', sets: [{ d: '', p: '', e: 5 }] } }, rpe: null, comment: 'hola', finished: ['e1'], sent: [] }))
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Empezar' }))
  const run = screen.getByRole('dialog', { name: 'Gimnasio' })
  expect(within(run).getByLabelText('Tu marca (kg)')).toHaveValue(21)
  await user.click(within(run).getByRole('button', { name: 'Terminar' }))
  expect(within(run).getByLabelText('Comentario')).toHaveValue('hola')
  await user.click(within(run).getByRole('button', { name: 'Guardar' }))
  expect(api.saveExerciseLog).toHaveBeenCalledWith(expect.objectContaining({ value: 21, rpe: 7, sets_done: [{ p: null, e: 5 }] }))
})

test('en un test no se inventa la marca', async () => {
  const user = userEvent.setup()
  training()
  api.listExercises.mockResolvedValue([{ ...press, name: 'Test máximo de dominada', is_test: true }])
  api.listExerciseLogs.mockResolvedValue([old('m1', 'x', 30)])
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Empezar' }))
  const run = screen.getByRole('dialog', { name: 'Gimnasio' })
  await endExercise(user, run)
  expect(within(run).getByLabelText('Tu marca (kg)')).toHaveValue(null)
  await user.click(within(run).getByRole('button', { name: 'Más kilos' })) // se cuenta desde la última
  expect(within(run).getByLabelText('Tu marca (kg)')).toHaveValue(32.5)
})

test('en una sesión de escalada, encadenar un bloque del muro lo apunta como ascensión y sube la marca', async () => {
  const user = userEvent.setup()
  api.listPlans.mockResolvedValue([plan])
  api.getPlan.mockResolvedValue({ ...detail, exercises: [{ ...detail.exercises[0], exercise_id: 'b4', sets: 4, reps: 4, load_kg: null,
    grade_min: 6, grade_max: 7, set_rest_s: 240 }] })
  api.listExercises.mockResolvedValue([{ ...press, id: 'b4', name: '4×4 en bloques', category: 'escalada', measure: 'grado' }])
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Empezar' }))
  await endExercise(user, screen.getByRole('dialog', { name: 'Gimnasio' }))
  await user.click(await screen.findByRole('button', { name: 'Ver bloques de 6B–6B+' }))
  const wall = await screen.findByRole('region', { name: 'Bloques del muro' })
  // Solo los del rango 6B–6B+, de fácil a difícil
  expect(within(wall).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Arista 6BEncadenado', 'Canto 6B+Encadenado'])
  await user.click(within(wall).getAllByRole('button', { name: 'Encadenado' })[1]!)
  // La misma hoja que en el bloque: estrellas, intentos y su grado (propone el del bloque)
  expect(within(screen.getByRole('group', { name: 'Grado' })).getByText('6B+')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: '4 estrellas' }))
  for (let i = 0; i < 3; i++) await user.click(screen.getByRole('button', { name: 'Más intentos' }))
  await user.click(screen.getByRole('button', { name: 'Subir grado' }))
  await user.click(screen.getByRole('button', { name: 'Apuntar' }))
  expect(ascents.logAscent).toHaveBeenCalledWith({ problemId: 'w3', stars: 4, grade: 8, attempts: 3 })
  await user.click(await screen.findByRole('button', { name: 'Volver a la sesión' }))
  expect(await within(wall).findByText('Encadenado ✓')).toBeInTheDocument()
  expect(menuValue('Tu marca')).toBe('6C')
})

test('los bloques del muro y su grado se ven antes de empezar y mientras se escala, no solo al acabar', async () => {
  const user = userEvent.setup()
  training()
  api.getPlan.mockResolvedValue({ ...detail, exercises: [{ ...detail.exercises[0], exercise_id: 'b4', sets: 4, reps: 4, load_kg: null,
    grade_min: 6, grade_max: 7, set_rest_s: 240 }] })
  api.listExercises.mockResolvedValue([{ ...press, id: 'b4', name: '4×4 en bloques', category: 'escalada', measure: 'grado' }])
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Empezar' }))
  const run = screen.getByRole('dialog', { name: 'Gimnasio' })
  await user.click(await within(run).findByRole('button', { name: 'Ver bloques de 6B–6B+' }))
  const list = await screen.findByRole('dialog', { name: '4×4 en bloques' })
  expect(within(list).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Arista 6BEncadenado', 'Canto 6B+Encadenado'])
  await user.click(within(list).getByRole('button', { name: 'Cerrar' }))
  await user.click(within(run).getByRole('button', { name: '▷ Empezar' }))
  expect(within(run).getByRole('button', { name: 'Ver bloques de 6B–6B+' })).toBeInTheDocument()
})

test('si falla al guardar, reintentar no duplica la sesión ni las marcas', async () => {
  const user = userEvent.setup()
  api.listPlans.mockResolvedValue([plan])
  api.getPlan.mockResolvedValue(detail)
  api.listExercises.mockResolvedValue([press])
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Empezar' }))
  const run = screen.getByRole('dialog', { name: 'Gimnasio' })
  await endExercise(user, run)
  await mark(user, run, '20')
  await user.click(within(within(run).getByRole('group', { name: 'Qué tal ha ido el ejercicio' })).getByRole('button', { name: /Justo/ }))
  await user.click(within(run).getByRole('button', { name: 'Terminar' }))
  api.saveExerciseLog.mockRejectedValueOnce(new Error('red'))
  await user.click(within(run).getByRole('button', { name: 'Guardar' }))
  expect(await within(run).findByRole('alert')).toHaveTextContent('No se pudo guardar la sesión')
  await user.click(within(run).getByRole('button', { name: 'Guardar' }))
  // La segunda vez actualiza la misma sesión y rehace sus marcas
  expect(api.saveDoneSession).toHaveBeenLastCalledWith(expect.anything())
  expect(api.deleteSessionMarks).toHaveBeenCalledTimes(2)
  expect(api.deleteSessionMarks).toHaveBeenCalledWith('L1')
})

test('sin cobertura la sesión se guarda en el móvil y sale ya como hecha', async () => {
  const user = userEvent.setup()
  training()
  setCacheOwner('u1')
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Empezar' }))
  const run = screen.getByRole('dialog', { name: 'Gimnasio' })
  await endExercise(user, run)
  await user.click(within(within(run).getByRole('group', { name: 'Qué tal ha ido el ejercicio' })).getByRole('button', { name: /Justo/ }))
  await user.click(within(run).getByRole('button', { name: 'Terminar' }))
  await user.click(within(within(run).getByRole('group', { name: 'Esfuerzo de la sesión' })).getByRole('button', { name: /Justo/ }))
  const line = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  await user.click(within(run).getByRole('button', { name: 'Guardar' }))
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Gimnasio' })).toBeNull())
  expect(api.saveDoneSession).not.toHaveBeenCalled()
  expect(await screen.findByRole('button', { name: 'Ver lo que hiciste' })).toBeInTheDocument()
  line.mockRestore()
})

test('«atrás» en una sesión a medias pregunta antes de salir; sin tocar nada, sale', async () => {
  const user = userEvent.setup()
  api.listPlans.mockResolvedValue([plan])
  api.getPlan.mockResolvedValue(detail)
  api.listExercises.mockResolvedValue([press])
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Empezar' }))
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog', { name: 'Gimnasio' })).not.toBeInTheDocument()
  await user.click(await screen.findByRole('button', { name: 'Empezar' }))
  const run = screen.getByRole('dialog', { name: 'Gimnasio' })
  await endExercise(user, run)
  await mark(user, run, '20')
  // Primero cierra los detalles; el siguiente «atrás» ya pregunta
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog', { name: '¿Salir de la sesión?' })).not.toBeInTheDocument()
  await user.keyboard('{Escape}')
  expect(await screen.findByRole('dialog', { name: '¿Salir de la sesión?' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Seguir entrenando' }))
  expect(screen.queryByRole('dialog', { name: '¿Salir de la sesión?' })).not.toBeInTheDocument()
  expect(screen.getByRole('dialog', { name: 'Gimnasio' })).toBeInTheDocument()
})

test('salir guardando deja la sesión a medias y se retoma con lo apuntado', async () => {
  const user = userEvent.setup()
  api.listPlans.mockResolvedValue([plan])
  api.getPlan.mockResolvedValue(detail)
  api.listExercises.mockResolvedValue([press])
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Empezar' }))
  const run = screen.getByRole('dialog', { name: 'Gimnasio' })
  await endExercise(user, run)
  await mark(user, run, '20')
  api.listSessionLogs.mockResolvedValue([{ id: 'L1', plan_id: 'p', plan_session_id: 's2', week: 1, scheduled_date: '2027-01-06', date: '2027-01-06', done: false, partial: true, rpe: null, comment: '' }])
  api.listExerciseLogs.mockResolvedValue([{ id: 'm', client_id: 'u1', session_log_id: 'L1', session_exercise_id: 'e1', exercise_id: 'x', date: '2027-01-06', value: 20, rpe: null, note: '' }])
  await user.click(within(run).getByRole('button', { name: 'Guardar y salir' }))
  expect(api.saveDoneSession).toHaveBeenLastCalledWith({ plan_id: 'p', plan_session_id: 's2', week: 1, scheduled_date: '2027-01-06',
    date: '2027-01-06', done: false, partial: true, rpe: null, comment: '' })
  expect(api.saveExerciseLog).toHaveBeenLastCalledWith(expect.objectContaining({ session_log_id: 'L1', session_exercise_id: 'e1', value: 20 }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(await screen.findByText(/A medias/)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Continuar' }))
  const again = screen.getByRole('dialog', { name: 'Gimnasio' })
  // Se abre en la pregunta del ejercicio que ya había acabado
  expect(within(again).getByLabelText('Tu marca (kg)')).toHaveValue(20)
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
  // El aviso de nivel se ve antes de empezar, sin abrir la lista
  expect(await screen.findByRole('status')).toHaveTextContent('Pide más nivel del que indicas (Campus board)')
  await user.click(screen.getByRole('button', { name: 'Gimnasio' }))
  const names = screen.getAllByRole('listitem').map((li) => li.textContent ?? '')
  expect(names[0]).toContain('Calentamiento')
  expect(names[0]).toContain('Press banca')
  expect(names[1]).toContain('Campus board')
  expect(names[1]).toContain('3–5 × 8–10 · CE 8(12)')
  expect(screen.getByRole('status')).toHaveTextContent('Pide más nivel del que indicas (Campus board)')
  await user.click(screen.getByRole('button', { name: /Campus board/ }))
  expect(screen.getByRole('dialog', { name: 'Campus board' })).toHaveTextContent('Pensado para nivel avanzado o superior')
  expect(screen.getByRole('dialog', { name: 'Campus board' })).toHaveTextContent('Hay que tener buena base.')
})

test('con carácter de esfuerzo se apunta cada serie', async () => {
  const user = userEvent.setup()
  api.listPlans.mockResolvedValue([plan])
  api.getPlan.mockResolvedValue({ ...detail, exercises: [{ ...detail.exercises[0], sets: 2, reps: 8, ce_max: 12 }] })
  api.listExercises.mockResolvedValue([press])
  api.listSessionLogs.mockResolvedValue([])
  api.listExerciseLogs.mockResolvedValue([])
  api.saveDoneSession.mockResolvedValue({ id: 'L1' })
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Empezar' }))
  const run = screen.getByRole('dialog', { name: 'Gimnasio' })
  await endExercise(user, run)
  await user.type(within(run).getByLabelText('Serie 1: hechas'), '8')
  await user.type(within(run).getByLabelText('Serie 1: posibles'), '12')
  await user.type(within(run).getByLabelText('Serie 2: hechas'), '7')
  await user.click(within(run).getByRole('button', { name: 'Guardar y salir' }))
  expect(api.saveExerciseLog).toHaveBeenCalledWith(expect.objectContaining({ sets_done: [{ d: 8, p: 12 }, { d: 7, p: null }] }))
})

const training = () => {
  api.listPlans.mockResolvedValue([plan])
  api.getPlan.mockResolvedValue(detail)
  api.listExercises.mockResolvedValue([press])
  api.listSessionLogs.mockResolvedValue([])
  api.listExerciseLogs.mockResolvedValue([])
}

test('Hoy enseña la sesión, lo que dura y la semana, con su propia barra', async () => {
  training()
  renderPage()
  expect(await screen.findByRole('heading', { level: 1, name: 'Hoy' })).toBeInTheDocument()
  expect(await screen.findByRole('heading', { name: 'Gimnasio' })).toBeInTheDocument()
  expect(screen.getByText('Semana 1 de 4 · Fuerza')).toBeInTheDocument()
  expect(screen.getByText('10 min')).toBeInTheDocument()
  expect(screen.getByText('1 ejercicio · 4 series')).toBeInTheDocument()
  expect(screen.getByRole('list', { name: 'Esta semana' })).toBeInTheDocument()
  // La lista de ejercicios no estorba hasta que se pide
  expect(screen.queryByText('Press banca')).not.toBeInTheDocument()
  expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Hoy', 'Plan', 'Marcas'])
  expect(screen.getByRole('link', { name: 'Muro' })).toHaveAttribute('href', '/')
})

test('en un día de descanso dice qué viene después', async () => {
  training()
  api.getPlan.mockResolvedValue({ ...detail, sessions: [detail.sessions[0]] })
  renderPage()
  expect(await screen.findByRole('heading', { name: 'Descanso' })).toBeInTheDocument()
  expect(screen.getByText('Lo próximo: Lun 11 de enero · Dedos máx')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Empezar' })).not.toBeInTheDocument()
})

test('tocar un día de la semana lo abre en Plan', async () => {
  const user = userEvent.setup()
  training()
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Lun 4 de enero: Dedos máx' }))
  expect(screen.getByRole('tab', { name: 'Plan' })).toHaveAttribute('aria-selected', 'true')
  expect(screen.getByRole('heading', { name: 'Dedos máx' })).toBeInTheDocument()
})

test('el entrenador que además entrena cambia entre su entreno y sus clientes', async () => {
  const user = userEvent.setup()
  training()
  auth.profile = { id: 'u1', display_name: 'Yo', is_coach: true, is_self_coached: true }
  renderPage()
  expect(await screen.findByRole('heading', { level: 1, name: 'Hoy' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Mis clientes' }))
  expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Hoy', 'Clientes', 'Mensajes', 'Planes'])
  await user.click(screen.getByRole('button', { name: 'Mi entreno' }))
  expect(screen.getByRole('tab', { name: 'Hoy' })).toBeInTheDocument()
})

test('quien se entrena solo edita sus planes y ejercicios desde Plan', async () => {
  const user = userEvent.setup()
  training()
  auth.profile = { id: 'u1', display_name: 'Yo', is_coach: false, is_self_coached: true }
  renderPage()
  await user.click(await screen.findByRole('tab', { name: 'Plan' }))
  await user.click(await screen.findByRole('button', { name: 'Editar mi plan' }))
  expect(screen.getByRole('heading', { level: 1, name: 'Mis planes' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Ejercicios' }))
  expect(await screen.findByRole('region', { name: 'Biblioteca' })).toBeInTheDocument()
})

test('en su propio plan, tocar un día en modo edición lo cambia solo esa semana', async () => {
  const user = userEvent.setup()
  training()
  auth.profile = { id: 'u1', display_name: 'Yo', is_coach: false, is_self_coached: true }
  const mine = { ...plan, owner_id: 'u1' }
  api.listPlans.mockResolvedValue([mine])
  api.getPlan.mockResolvedValue({ ...detail, plan: mine })
  api.saveSession.mockResolvedValue({ id: 'copia' })
  renderPage()
  await user.click(await screen.findByRole('tab', { name: 'Plan' }))
  await user.click(await screen.findByRole('button', { name: 'Editar mi plan' }))
  expect(screen.getByText('Toca un día para cambiarlo, o el nombre de la fase.')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Miércoles 6: Gimnasio, cambiar' }))
  await user.click(within(screen.getByRole('dialog', { name: 'Miércoles 6' })).getByRole('button', { name: /Descanso/ }))
  // Se copia la semana tipo a la semana 1 y de ella se quita el miércoles
  await waitFor(() => expect(api.deleteSession).toHaveBeenCalledWith('copia'))
  expect(api.saveBlock).toHaveBeenCalledWith({ custom_weeks: [1] }, 'b')
  expect(api.saveSession).toHaveBeenCalledTimes(2)
  expect(await screen.findByRole('button', { name: 'Terminar de editar' })).toBeInTheDocument()
})

test('un mensaje sin leer se avisa en la pestaña «Chat», no en «Hoy»', async () => {
  training()
  api.listLinks.mockResolvedValue([link('k', 'u1')])
  chat.listUnread.mockResolvedValue([said('k', 'u1', 'k', 'Hoy no fuerces')])
  renderPage()
  expect(within(await screen.findByRole('tab', { name: /Chat/ })).getByLabelText('1 sin leer')).toBeInTheDocument()
  expect(screen.queryByText(/Hoy no fuerces/)).toBeNull()
})

test('el entrenador ve cada cliente con su semana y lo que pide atención', async () => {
  auth.profile = { id: 'k', display_name: 'Coach', is_coach: true, is_self_coached: false }
  api.listLinks.mockResolvedValue([{ coach_id: 'k', client_id: 'u1', status: 'activo', created_at: '', goal: 'Encadenar un 7A' }])
  api.listPlans.mockResolvedValue([plan])
  api.getPlan.mockResolvedValue(detail)
  api.listClientsSessionLogs.mockResolvedValue([
    { id: 'L1', client_id: 'u1', plan_id: 'p', plan_session_id: 's1', week: 1, scheduled_date: '2027-01-04', date: '2027-01-04', done: true, rpe: 9, comment: '' },
  ])
  const user = userEvent.setup()
  renderPage()
  await user.click(await screen.findByRole('tab', { name: 'Clientes' }))
  const row = (await screen.findByRole('list', { name: 'Clientes' }))
  expect(await within(row).findByRole('img', { name: 'Esta semana: 1 de 2 hechas' })).toBeInTheDocument()
  expect(within(row).getByRole('button', { name: /Yo/ })).toHaveTextContent('Muy duro')
})

const doneLog = { id: 'L1', plan_id: 'p', plan_session_id: 's2', week: 1, scheduled_date: '2027-01-06', date: '2027-01-05', done: true, partial: false, rpe: 7, comment: '' }
const doneMark = { id: 'm', client_id: 'u1', session_log_id: 'L1', session_exercise_id: 'e1', exercise_id: 'x', date: '2027-01-05', value: 20, rpe: 7, note: '' }

test('abrir una sesión hecha y cerrarla sin tocar nada no la cambia', async () => {
  const user = userEvent.setup()
  training()
  api.listSessionLogs.mockResolvedValue([doneLog])
  api.listExerciseLogs.mockResolvedValue([doneMark])
  renderPage()
  // Se hizo ayer en lugar de hoy: se abre desde Plan
  await user.click(await screen.findByRole('tab', { name: 'Plan' }))
  await user.click(await screen.findByRole('button', { name: 'Mar 5 de enero: Gimnasio, hecho' }))
  await user.click(screen.getByRole('button', { name: 'Repetir la sesión' }))
  await user.click(screen.getByRole('button', { name: 'Guardar y salir' }))
  expect(api.saveDoneSession).not.toHaveBeenCalled()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('salir a medias de una repetición no desmarca la sesión hecha ni le cambia el día', async () => {
  const user = userEvent.setup()
  training()
  api.listSessionLogs.mockResolvedValue([doneLog])
  api.listExerciseLogs.mockResolvedValue([doneMark])
  renderPage()
  await user.click(await screen.findByRole('tab', { name: 'Plan' }))
  await user.click(await screen.findByRole('button', { name: 'Mar 5 de enero: Gimnasio, hecho' }))
  await user.click(screen.getByRole('button', { name: 'Repetir la sesión' }))
  const run = screen.getByRole('dialog', { name: 'Gimnasio' })
  await endExercise(user, run)
  await user.click(within(run).getByRole('button', { name: 'Guardar y salir' }))
  expect(api.saveDoneSession).toHaveBeenLastCalledWith(expect.objectContaining({ done: true, partial: false, date: '2027-01-05' }))
})

test('al salir se cierra al momento, aunque el guardado tarde o falle', async () => {
  const user = userEvent.setup()
  training()
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Empezar' }))
  const run = screen.getByRole('dialog', { name: 'Gimnasio' })
  await endExercise(user, run)
  api.saveDoneSession.mockReturnValueOnce(new Promise(() => {})) // nunca responde
  await user.click(within(run).getByRole('button', { name: 'Guardar y salir' }))
  expect(screen.queryByRole('dialog', { name: 'Gimnasio' })).not.toBeInTheDocument()
  expect(api.saveDoneSession).toHaveBeenCalled()
})

test('Hoy enseña lo que toca de todos los planes en marcha', async () => {
  training()
  const mine = { ...plan, id: 'p2', name: 'Propio', start_date: '2027-01-04' }
  api.listPlans.mockResolvedValue([plan, mine])
  api.getPlan.mockImplementation(async (id: string) => (id === 'p' ? detail : {
    plan: mine, blocks: [{ ...detail.blocks[0], id: 'b2' }], exercises: [],
    sessions: [{ id: 's9', block_id: 'b2', week: null, weekday: 2, position: 0, kind: 'movilidad', title: 'Estirar', notes: '' }],
  }))
  renderPage()
  expect(await screen.findByRole('heading', { name: 'Gimnasio' })).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Estirar' })).toBeInTheDocument()
})

/** Entra a editar su propio plan, con la sesión del miércoles. */
async function editing(user: ReturnType<typeof userEvent.setup>, change: Record<string, unknown> = {}) {
  training()
  auth.profile = { id: 'u1', display_name: 'Yo', is_coach: false, is_self_coached: true }
  const mine = { ...plan, owner_id: 'u1' }
  api.listPlans.mockResolvedValue([mine])
  api.getPlan.mockResolvedValue({ ...detail, plan: mine, ...change })
  renderPage()
  await user.click(await screen.findByRole('tab', { name: 'Plan' }))
  await user.click(await screen.findByRole('button', { name: 'Editar mi plan' }))
}

test('cambiar un día hecho avisa aunque esa semana ya estuviera retocada', async () => {
  const user = userEvent.setup()
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
  api.listSessionLogs.mockResolvedValue([])
  const editingRetouched = editing(user, { blocks: [{ ...detail.blocks[0], custom_weeks: [1] }], sessions: [{ ...detail.sessions[1], id: 's7', week: 1 }] })
  api.listSessionLogs.mockResolvedValue([{ ...doneLog, plan_session_id: 's7', date: '2027-01-06' }])
  await editingRetouched
  await user.click(screen.getByRole('button', { name: 'Miércoles 6: Gimnasio, cambiar' }))
  await user.click(within(screen.getByRole('dialog', { name: 'Miércoles 6' })).getByRole('button', { name: /Descanso/ }))
  expect(confirm).toHaveBeenCalled()
  expect(api.deleteSession).not.toHaveBeenCalled()
  confirm.mockRestore()
})

test('un día con dos sesiones las enseña las dos y avisa antes de sustituirlas', async () => {
  const user = userEvent.setup()
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
  await editing(user, { sessions: [...detail.sessions, { ...detail.sessions[1], id: 's8', position: 1, kind: 'movilidad', title: 'Estirar' }] })
  await user.click(screen.getByRole('button', { name: 'Miércoles 6: Gimnasio + Estirar, cambiar' }))
  await user.click(within(screen.getByRole('dialog', { name: 'Miércoles 6' })).getByRole('button', { name: /Descanso/ }))
  expect(confirm).toHaveBeenCalledWith(expect.stringContaining('Estirar'))
  expect(api.deleteSession).not.toHaveBeenCalled()
  confirm.mockRestore()
})

test('cambiar los días de un plan hecho por la app pregunta si reestructurarlo', async () => {
  const user = userEvent.setup()
  api.getAthlete.mockResolvedValue({ planId: 'p', answers: { dias: [0, 2], material: [], roca: [] } })
  await editing(user)
  await user.click(screen.getByRole('button', { name: 'Días de entreno' }))
  const sheet = screen.getByRole('dialog', { name: 'Días de entreno' })
  await user.click(within(sheet).getByRole('button', { name: 'Viernes' }))
  await user.click(within(sheet).getByRole('button', { name: 'Guardar' }))
  const ask = screen.getByRole('dialog', { name: '¿Reestructuro el plan?' })
  await user.click(within(ask).getByRole('button', { name: 'No, solo cambiar los días' }))
  await waitFor(() => expect(api.saveSession.mock.calls.map((c) => (c[0] as { weekday: number }).weekday)).toEqual([0, 2, 4]))
  expect(api.savePlan).toHaveBeenCalledWith({ name: 'Temporada', start_date: '2027-01-04', client_id: 'u1', group_id: null })
})

test('el jueves pregunta por la roca y deja el viernes libre sin perder lo ya hecho', async () => {
  const user = userEvent.setup()
  api.getAthlete.mockResolvedValue({ planId: 'p', answers: { dias: [0, 2], material: [], roca: [0], edad: 2, anos: 2, constante: 3, grado: 2, via: 2, dolor: 0, lesion: 0, domi: 2, regleta: 3, objetivo: 3, disciplina: 0, tiempo: 1, sueno: 2, fecha: 0 } })
  training()
  const mine = { ...plan, owner_id: 'u1' }
  api.listPlans.mockResolvedValue([mine])
  api.getPlan.mockResolvedValue({ ...detail, plan: mine })
  api.listSessionLogs.mockResolvedValue([{ id: 'L', plan_id: 'p', plan_session_id: detail.sessions[0]!.id, week: 1, scheduled_date: '2027-01-04', date: '2027-01-04', done: true, rpe: null, comment: '' }])
  api.saveSession.mockResolvedValue({ id: 'copia' })
  render(<MemoryRouter><TrainingPage today="2027-01-07" /></MemoryRouter>)
  await user.click(await screen.findByRole('button', { name: 'Sábado' }))
  await waitFor(() => expect(api.saveAthlete).toHaveBeenCalledWith(expect.objectContaining({ weekend: '2027-01-04' })))
  // El lunes ya hecho pasa a la copia de la semana
  expect(api.saveSessionLog).toHaveBeenCalledWith(expect.objectContaining({ plan_session_id: 'copia' }), 'L')
})

test('a las cuatro semanas repasa el mes, pregunta por molestias y prepara lo siguiente', async () => {
  const user = userEvent.setup()
  training()
  const mine = { ...plan, owner_id: 'u1' }
  api.listPlans.mockResolvedValue([mine])
  api.getPlan.mockResolvedValue({ ...detail, plan: mine })
  api.getAthlete.mockResolvedValue({ planId: 'p', answers: { dias: [0, 2], material: [], roca: [], dolor: 0, grado: 1 } })
  render(<MemoryRouter><TrainingPage today="2027-02-02" /></MemoryRouter>)
  await user.click(await screen.findByRole('button', { name: 'Ver mi mes' }))
  const sheet = screen.getByRole('dialog', { name: 'Tu mes' })
  await user.click(within(sheet).getByRole('button', { name: 'Nada' }))
  await user.click(await within(sheet).findByRole('button', { name: 'Dejarlo como está' }))
  await waitFor(() => expect(api.saveAthlete).toHaveBeenCalledWith(expect.objectContaining({ reviewed: '2027-02-02' })))
})

test('en el plan propio dice cuánto poner según la última vez', async () => {
  const user = userEvent.setup()
  training()
  const mine = { ...plan, owner_id: 'u1' }
  api.listPlans.mockResolvedValue([mine])
  api.getPlan.mockResolvedValue({ ...detail, plan: mine })
  api.listExerciseLogs.mockResolvedValue([{ id: 'm', session_log_id: 'otra', session_exercise_id: 'e1', exercise_id: 'x', date: '2027-01-01', value: 20, rpe: 5, note: '' }])
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Empezar' }))
  expect(screen.getByRole('dialog', { name: 'Gimnasio' })).toHaveTextContent('La última vez con 20 kg te sobraba: hoy prueba con 22,5 kg.')
})

test('en la semana 2 el peso ya ha subido, antes y durante la sesión, y en el plan propio manda esa subida', async () => {
  const user = userEvent.setup()
  training()
  const mine = { ...plan, owner_id: 'u1', start_date: '2026-12-28' }
  api.listPlans.mockResolvedValue([mine])
  api.getPlan.mockResolvedValue({ ...detail, plan: mine, exercises: [{ ...detail.exercises[0]!, load_kg: 40, load_step: 2.5 }] })
  api.listExerciseLogs.mockResolvedValue([{ id: 'm', session_log_id: 'otra', session_exercise_id: 'e1', exercise_id: 'x', date: '2027-01-01', value: 20, rpe: 5, note: '' }])
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Gimnasio' }))
  expect(await screen.findByRole('list', { name: 'Ejercicios' })).toHaveTextContent('4 × 6 · 42,5 kg')
  await user.click(screen.getByRole('button', { name: 'Empezar' }))
  const run = screen.getByRole('dialog', { name: 'Gimnasio' })
  expect(run).toHaveTextContent('42,5 kg · 6 repeticiones')
  expect(run).not.toHaveTextContent('hoy prueba con')
})

test('con un % del test que sube, el cliente ve sus kilos', async () => {
  const user = userEvent.setup()
  training()
  api.getPlan.mockResolvedValue({ ...detail, plan: { ...plan, start_date: '2026-12-28' }, exercises: [{ ...detail.exercises[0]!, load_kg: null, load_pct: 80, load_step: 2.5, test_exercise_id: 't' }] })
  api.listPlans.mockResolvedValue([{ ...plan, start_date: '2026-12-28' }])
  api.listExerciseLogs.mockResolvedValue([{ id: 'm', session_log_id: 'otra', session_exercise_id: null, exercise_id: 't', date: '2027-01-01', value: 20, rpe: null, note: '' }])
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Gimnasio' }))
  expect(await screen.findByRole('list', { name: 'Ejercicios' })).toHaveTextContent('4 × 6 · 16,5 kg')
})

test('decir que un ejercicio molesta lo quita del plan y lo recuerda', async () => {
  const user = userEvent.setup()
  training()
  const mine = { ...plan, owner_id: 'u1' }
  api.listPlans.mockResolvedValue([mine])
  api.getPlan.mockResolvedValue({ ...detail, plan: mine })
  api.getAthlete.mockResolvedValue({ planId: 'p', answers: { dias: [0, 2], material: [], roca: [] } })
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Empezar' }))
  await user.click(screen.getByRole('button', { name: 'Cómo se hace' }))
  await user.click(screen.getByRole('button', { name: 'Dar por terminado' }))
  await user.click(screen.getByRole('button', { name: /Como debía/ }))
  await user.click(screen.getByRole('button', { name: 'Apuntar más detalles' }))
  await user.click(await screen.findByRole('button', { name: 'Me molesta' }))
  await user.click(screen.getByRole('button', { name: /Siguiente ejercicio|Terminar/ }))
  await user.click(screen.getByRole('button', { name: 'Guardar y salir' }))
  await vi.waitFor(() => expect(api.deleteSessionExercise).toHaveBeenCalledWith('e1'))
  expect(api.saveAthlete.mock.calls.at(-1)![0]).toMatchObject({ answers: { opinion: expect.anything() } })
})

test('quien ya tiene plan puede pedir otro hecho con las preguntas, y cancelar vuelve a sus planes', async () => {
  const user = userEvent.setup()
  training()
  localStorage.clear()
  auth.profile = { id: 'u1', display_name: 'Yo', is_coach: false, is_self_coached: true }
  renderPage()
  await user.click(await screen.findByRole('tab', { name: 'Plan' }))
  await user.click(await screen.findByRole('button', { name: 'Editar mi plan' }))
  await user.click(screen.getByRole('button', { name: 'Prepárame un plan con unas preguntas' }))
  expect(await screen.findByRole('region', { name: 'Cuestionario' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Cancelar' }))
  expect(screen.getByRole('button', { name: 'Prepárame un plan con unas preguntas' })).toBeInTheDocument()
})
test('el entrenador no ve la opción de plan con preguntas en sus planes', async () => {
  const user = userEvent.setup()
  training()
  auth.profile = { id: 'k', display_name: 'Coach', is_coach: true, is_self_coached: false }
  renderPage()
  await user.click(await screen.findByRole('tab', { name: 'Planes' }))
  expect(screen.queryByRole('button', { name: 'Prepárame un plan con unas preguntas' })).toBeNull()
})

test('si se cierra la app a mitad de la sesión, al volver se retoma lo apuntado', async () => {
  const user = userEvent.setup()
  localStorage.clear()
  api.listPlans.mockResolvedValue([plan])
  api.getPlan.mockResolvedValue(detail)
  api.listExercises.mockResolvedValue([press])
  const first = renderPage()
  await user.click(await screen.findByRole('button', { name: 'Empezar' }))
  const run = screen.getByRole('dialog', { name: 'Gimnasio' })
  await endExercise(user, run)
  await mark(user, run, '20')
  first.unmount() // la app se cierra sin pulsar «Guardar y salir»
  expect(api.saveDoneSession).not.toHaveBeenCalled()
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Empezar' }))
  const again = screen.getByRole('dialog', { name: 'Gimnasio' })
  expect(within(again).getByText('Retomas la sesión donde la dejaste.')).toBeInTheDocument()
  // Se abre en la pregunta del ejercicio que ya había acabado
  expect(within(again).getByLabelText('Tu marca (kg)')).toHaveValue(20)
})

test('el test de dedos pide el canto y lo guarda con la marca', async () => {
  const user = userEvent.setup()
  api.listPlans.mockResolvedValue([plan])
  api.getPlan.mockResolvedValue(detail)
  api.listExercises.mockResolvedValue([{ ...press, name: 'Test máximo de dedos', is_test: true }])
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Empezar' }))
  const run = screen.getByRole('dialog', { name: 'Gimnasio' })
  await endExercise(user, run)
  await user.selectOptions(within(run).getByLabelText('Canto (mm)'), '35')
  await mark(user, run, '12')
  await user.click(within(run).getByRole('button', { name: 'Guardar y salir' }))
  expect(api.saveExerciseLog).toHaveBeenLastCalledWith(expect.objectContaining({ value: 12, edge_mm: 35 }))
})

test('sin elegir el canto no se guarda la marca de un test de dedos', async () => {
  const user = userEvent.setup()
  api.listPlans.mockResolvedValue([plan])
  api.getPlan.mockResolvedValue(detail)
  api.listExercises.mockResolvedValue([{ ...press, name: 'Test máximo de dedos', is_test: true }])
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Empezar' }))
  const run = screen.getByRole('dialog', { name: 'Gimnasio' })
  await endExercise(user, run)
  await mark(user, run, '12')
  await user.click(within(run).getByRole('button', { name: 'Guardar y salir' }))
  expect(await within(run).findByRole('alert')).toHaveTextContent('Elige el canto')
  expect(api.saveDoneSession).not.toHaveBeenCalled()
})

test('el gesto de atrás en los ejercicios de hoy vuelve a Hoy', async () => {
  const user = userEvent.setup()
  const Atras = () => { const navigate = useNavigate(); return <button type="button" onClick={() => navigate(-1)}>gesto</button> }
  render(<MemoryRouter initialEntries={['/comunidad', '/entreno']} initialIndex={1}><TrainingPage today="2027-01-06" /><Atras /></MemoryRouter>)
  await user.click(await screen.findByRole('button', { name: 'Gimnasio' }))
  expect(screen.getByRole('list', { name: 'Ejercicios' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'gesto' }))
  expect(screen.queryByRole('list', { name: 'Ejercicios' })).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Gimnasio' })).toBeInTheDocument()
})

describe('la guía de Entreno', () => {
  const first = (name: string) => screen.findByRole('dialog', { name }, { timeout: 3000 })
  const pause = () => new Promise((done) => setTimeout(done, 1100))
  beforeEach(() => { api.listLinks.mockResolvedValue([]); api.listPlans.mockResolvedValue([]) })

  test('sin Entreno activado no sale', async () => {
    auth.profile = { id: 'u1', display_name: 'Yo', is_coach: false, is_self_coached: false, guides_seen: [] }
    renderPage()
    await screen.findByRole('heading', { name: 'Entrena con un plan' })
    await pause()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  test('primero el permiso de datos y, al contestarlo, la guía', async () => {
    const user = userEvent.setup()
    auth.profile = { ...sinRespuesta, is_self_coached: true, guides_seen: [] }
    renderPage()
    const banner = await screen.findByRole('dialog', { name: 'Tus datos de entreno' })
    await pause()
    expect(screen.getAllByRole('dialog')).toEqual([banner])
    await user.click(within(banner).getByRole('button', { name: 'Aceptar' }))
    expect(await first('Empieza por aquí')).toHaveTextContent('1 de 3')
  })

  test('con entrenador no habla de pedir un plan', async () => {
    api.listLinks.mockResolvedValue([{ coach_id: 'k', client_id: 'u1', status: 'activo', created_at: '' }])
    auth.profile = { id: 'u1', display_name: 'Yo', is_coach: false, is_self_coached: false, guides_seen: [] }
    renderPage()
    expect(await first('Tu semana')).toHaveTextContent('1 de 2')
  })

  test('un entrenador que también entrena tiene una guía en cada lado', async () => {
    const user = userEvent.setup()
    auth.profile = { id: 'u1', display_name: 'Yo', is_coach: true, is_self_coached: true, guides_seen: ['atleta-empezar', 'atleta-plan', 'atleta-marcas'] }
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Mis clientes' }))
    expect(await first('Lo que te espera')).toHaveTextContent('1 de 3')
  })
})

test('lo que hiciste: series, kilos, cómo fue y lo que escribiste; repetirla está dentro', async () => {
  const user = userEvent.setup()
  training()
  api.getPlan.mockResolvedValue(twoExercises)
  api.listExercises.mockResolvedValue([press, plancha])
  api.listSessionLogs.mockResolvedValue([{ ...doneLog, date: '2027-01-06', rpe: 7, comment: 'La última, muy justa.' }])
  api.listExerciseLogs.mockResolvedValue([{ ...doneMark, value: 22.5, rpe: 9 }])
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Ver lo que hiciste' }))
  expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Press banca4 × 6 · 22,5\u00a0kgMuy duro', 'PlanchaSin apuntar'])
  expect(screen.getByText('Miércoles 6 · hecha ✓ · justo')).toBeInTheDocument()
  expect(screen.getByText('La última, muy justa.')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Repetir la sesión' }))
  expect(screen.getByRole('dialog', { name: 'Gimnasio' })).toBeInTheDocument()
})

test('la sesión que quedó sin hacer se pasa a un día libre con un toque, o al que se elija', async () => {
  const user = userEvent.setup()
  training()
  renderPage()
  const card = await screen.findByRole('group', { name: 'Te falta «Dedos máx», del lunes' })
  expect(card).toHaveTextContent('Mañana lo tienes libre.')
  await user.click(within(card).getByRole('button', { name: 'Pasar a mañana' }))
  expect(api.saveSessionLog).toHaveBeenLastCalledWith(expect.objectContaining({ plan_session_id: 's1', week: 1, scheduled_date: '2027-01-04', date: '2027-01-07', done: false }), undefined)
  await user.click(within(card).getByRole('button', { name: 'Otro día' }))
  const sheet = screen.getByRole('dialog', { name: 'Mover a otro día' })
  expect(within(within(sheet).getByRole('group')).getAllByRole('button').map((b) => b.textContent)).toEqual(['Miércoles 6', 'Jueves 7', 'Viernes 8', 'Sábado 9', 'Domingo 10', 'Lunes 11', 'Martes 12'])
  expect(within(sheet).getByRole('button', { name: 'Elige otro día' })).toBeDisabled()
  await user.click(within(sheet).getByRole('button', { name: 'Sábado 9' }))
  await user.click(within(sheet).getByRole('button', { name: 'Mover al sábado 9' }))
  expect(api.saveSessionLog).toHaveBeenLastCalledWith(expect.objectContaining({ plan_session_id: 's1', date: '2027-01-09' }), undefined)
})

test('el aviso de la sesión sin hacer se quita y no vuelve; si está a medias o hecha, no sale', async () => {
  const user = userEvent.setup()
  training()
  const first = renderPage()
  await user.click(await screen.findByRole('button', { name: 'Quitar el aviso' }))
  expect(screen.queryByText(/Dedos máx/)).not.toBeInTheDocument()
  first.unmount()
  const second = renderPage()
  await screen.findByRole('button', { name: 'Empezar' })
  expect(screen.queryByRole('button', { name: 'Quitar el aviso' })).not.toBeInTheDocument()
  second.unmount()
  localStorage.clear()
  api.listSessionLogs.mockResolvedValue([{ ...doneLog, plan_session_id: 's1', scheduled_date: '2027-01-04', date: '2027-01-04', done: false, partial: true }])
  renderPage()
  await screen.findByRole('button', { name: 'Empezar' })
  expect(screen.queryByRole('button', { name: 'Quitar el aviso' })).not.toBeInTheDocument()
})

// ── Mandar un vídeo al entrenador sin salir del entreno

/** Empieza la sesión de hoy, con dos ejercicios, y llega al descanso de la primera serie */
async function toRest(user: ReturnType<typeof userEvent.setup>) {
  api.getPlan.mockResolvedValue(detail)
  api.listExercises.mockResolvedValue([press])
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Empezar' }))
  const run = screen.getByRole('dialog', { name: 'Gimnasio' })
  await user.click(within(run).getByRole('button', { name: /Empezar/ }))
  await user.click(within(run).getByRole('button', { name: 'Empezar ya' }))
  await user.click(await within(run).findByRole('button', { name: /Serie hecha/ }))
  return run
}
const film = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.upload(document.querySelector<HTMLInputElement>('input[type=file]')!, new File(['v'], 'a.mov', { type: 'video/quicktime' }))
  return within(await screen.findByRole('dialog', { name: 'Antes de enviar' }))
}

test('en el descanso se manda la serie recién hecha, sin parar el contador ni salir de la sesión', async () => {
  const user = userEvent.setup()
  api.listLinks.mockResolvedValue([link('k', 'u1')])
  api.listPlans.mockResolvedValue([plan])
  const run = await toRest(user)
  await user.click(within(run).getByRole('button', { name: /Enviar la serie 1 a Coach/ }))
  let p = await film(user)
  // «Atrás» cierra lo que se iba a enviar, no la sesión
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog', { name: 'Antes de enviar' })).toBeNull()
  expect(screen.queryByRole('dialog', { name: '¿Salir de la sesión?' })).toBeNull()
  await user.click(within(run).getByRole('button', { name: /Enviar la serie 1 a Coach/ }))
  p = await film(user)
  expect(p.getByText('Press banca')).toBeInTheDocument()
  expect(p.getByText('Serie 1 · 20 kg')).toBeInTheDocument()
  // Se acaba el descanso mientras tanto: lo elegido no se pierde
  await user.click(within(run).getByRole('button', { name: 'Saltar' }))
  expect(within(run).getByText('Serie 2 de 4')).toBeInTheDocument()
  await user.type(p.getByRole('textbox'), 'Mira la cadera')
  await user.click(p.getByRole('button', { name: 'Enviar a Coach' }))
  await waitFor(() => expect(box.add).toHaveBeenCalledWith(expect.objectContaining({ coach_id: 'k', client_id: 'u1', sender_id: 'u1', body: 'Mira la cadera', state: 'pendiente' })))
  expect(box.items[0]!.files[0]!.meta).toMatchObject({ kind: 'video', about: { exercise_id: 'x', name: 'Press banca', detail: 'Serie 1 · 20\u00a0kg' } })
  expect(document.querySelector('.toast')).toHaveTextContent('Enviando el vídeo a Coach')
  expect(run).toBeInTheDocument()
  expect(within(run).getByText('Serie 2 de 4')).toBeInTheDocument()
})

test('si el vídeo no se puede enviar, se dice aunque no se esté en el chat', async () => {
  const user = userEvent.setup()
  api.listLinks.mockResolvedValue([link('k', 'u1')])
  api.listPlans.mockResolvedValue([plan])
  const run = await toRest(user)
  await user.click(within(run).getByRole('button', { name: /Enviar la serie 1/ }))
  await user.click((await film(user)).getByRole('button', { name: 'Enviar a Coach' }))
  await waitFor(() => expect(box.items).toHaveLength(1))
  box.items = [{ ...box.items[0]!, state: 'fallo', why: 'No queda sitio' }]
  box.tell()
  expect(document.querySelector('.toast')).toHaveTextContent('No se pudo enviar el vídeo. Míralo en Chat')
})

test('desde la ficha de un ejercicio se manda un vídeo, con sus kilos en la etiqueta', async () => {
  const user = userEvent.setup()
  api.listLinks.mockResolvedValue([link('k', 'u1')])
  api.listPlans.mockResolvedValue([plan])
  api.getPlan.mockResolvedValue(detail)
  api.listExercises.mockResolvedValue([press])
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Gimnasio' }))
  await user.click(await screen.findByRole('button', { name: /Press banca/ }))
  await user.click(within(screen.getByRole('dialog', { name: 'Press banca' })).getByRole('button', { name: 'Enviar un vídeo a Coach' }))
  // La ficha se cierra: detrás queda la pantalla de donde se venía
  expect(screen.queryByRole('dialog', { name: 'Press banca' })).toBeNull()
  expect((await film(user)).getByText('20 kg')).toBeInTheDocument()
})

test('sin entrenador, o si ya no entrenan juntos, no se ofrece enviar nada', async () => {
  const user = userEvent.setup()
  auth.profile = { id: 'u1', display_name: 'Yo', is_coach: false, is_self_coached: true }
  api.listLinks.mockResolvedValue([link('k', 'u1', 'terminado')])
  api.listPlans.mockResolvedValue([{ ...plan, owner_id: 'u1' }])
  const run = await toRest(user)
  expect(within(run).getByText('Descansa')).toBeInTheDocument()
  expect(within(run).queryByRole('button', { name: /Enviar/ })).toBeNull()
  await user.click(within(run).getByRole('button', { name: 'Saltar' }))
  await user.click(within(run).getByRole('button', { name: 'Cómo se hace' }))
  expect(screen.queryByRole('button', { name: /Enviar/ })).toBeNull()
})

test('con dos entrenadores se manda al del plan', async () => {
  const user = userEvent.setup()
  api.listLinks.mockResolvedValue([link('k2', 'u1'), link('k', 'u1')])
  members.listMembers.mockResolvedValueOnce([{ id: 'k', name: 'Coach' }, { id: 'k2', name: 'Berta' }, { id: 'u1', name: 'Yo' }])
  api.listPlans.mockResolvedValue([plan])
  const run = await toRest(user)
  expect(within(run).getAllByRole('button', { name: /Enviar la serie/ }).map((b) => b.textContent)).toEqual([expect.stringContaining('Coach')])
})

test('en el chat, los ejercicios de hoy están para decir de cuál es un vídeo', async () => {
  const user = userEvent.setup()
  api.listLinks.mockResolvedValue([link('k', 'u1')])
  api.listPlans.mockResolvedValue([plan])
  api.getPlan.mockResolvedValue(detail)
  api.listExercises.mockResolvedValue([press])
  renderPage()
  await user.click(await screen.findByRole('tab', { name: /^Chat/ }))
  const list = await screen.findByRole('list', { name: 'Los de hoy' })
  await waitFor(() => expect(within(list).getAllByRole('listitem').map((x) => x.textContent)).toEqual(['Press banca|20\u00a0kg|4 × 6 · 20 kg · descanso 1′30″']))
})
