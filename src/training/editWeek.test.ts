import type { PlanDetail, SessionExercise } from '../data/training.ts'

const api = vi.hoisted(() => ({
  saveSession: vi.fn(async (..._a: unknown[]) => ({ id: 'copia' })),
  saveSessionExercise: vi.fn(async (..._a: unknown[]) => ({})),
  saveBlock: vi.fn(async (..._a: unknown[]) => ({ id: 'b2' })),
  savePlan: vi.fn(async (..._a: unknown[]) => ({ id: 'p2' })),
  deleteSession: vi.fn(async (..._a: unknown[]) => {}),
  deletePlan: vi.fn(async (..._a: unknown[]) => {}),
  deleteBlock: vi.fn(async (..._a: unknown[]) => {}),
  listExercises: vi.fn(async () => []), saveAthlete: vi.fn(),
}))
vi.mock('../data/training.ts', () => api)
const { copySession, copyTo, retouchWeek } = await import('./editWeek.ts')
const { moveDays } = await import('./replacePlan.ts')

const press = { id: 'e1', session_id: 's1', position: 0, exercise_id: 'x', section: 'principal', sets: 3, reps: 8, work_s: null, rest_s: null, set_rest_s: 120,
  load_kg: 40, load_step: 2.5, load_pct: null, test_exercise_id: null, rpe_target: null, grade_min: null, grade_max: null, problem_ids: [], notes: '' } satisfies SessionExercise
const block = { id: 'b', position: 0, name: 'Fuerza', goal: 'fuerza', weeks: 4, custom_weeks: [] }
const session = { id: 's1', block_id: 'b', week: null, weekday: 0, position: 0, kind: 'gimnasio', title: 'Gimnasio', notes: '' }
const detail: PlanDetail = {
  plan: { id: 'p', owner_id: 'k', name: 'Temporada', start_date: '2027-01-04', client_id: 'c', group_id: null, parent_plan_id: null, notes: '' },
  blocks: [block], sessions: [session], exercises: [press],
}

beforeEach(() => vi.clearAllMocks())

test('retocar la semana 3 guarda el peso que tocaba, ya sin subida', async () => {
  await retouchWeek(detail, block, 3)
  expect(api.saveSession).toHaveBeenCalledWith(expect.objectContaining({ week: 3 }))
  expect(api.saveSessionExercise).toHaveBeenCalledWith(expect.objectContaining({ session_id: 'copia', load_kg: 45, load_step: null }))
})

test('copiar a la semana tipo conserva el peso de partida y la subida', async () => {
  await copySession(detail, session, 'b', null)
  expect(api.saveSessionExercise).toHaveBeenCalledWith(expect.objectContaining({ load_kg: 40, load_step: 2.5 }))
})

test('partir el plan tras dos semanas sigue por el peso de la tercera', async () => {
  await moveDays(detail, 'c', '2027-01-18', [1])
  expect(api.saveBlock).toHaveBeenCalledWith(expect.objectContaining({ plan_id: 'p2', weeks: 2 }))
  expect(api.saveSessionExercise).toHaveBeenCalledWith(expect.objectContaining({ load_kg: 45, load_step: 2.5 }))
})

test('si falla un ejercicio a mitad de copia, la sesión a medias se borra', async () => {
  api.saveSessionExercise.mockRejectedValueOnce(new Error('sin red'))
  await expect(copySession(detail, session, 'b', null)).rejects.toThrow('sin red')
  expect(api.deleteSession).toHaveBeenCalledWith('copia')
})

test('copiar a martes y viernes crea dos sesiones con sus ejercicios; en un día ocupado va detrás', async () => {
  const busy = { ...detail, sessions: [session, { ...session, id: 's2', weekday: 4, position: 2 }, { ...session, id: 's3', weekday: 1, week: 2 }] }
  await copyTo(busy, session, [1, 4], block, null)
  expect(api.saveSession.mock.calls.map(([v]) => v)).toEqual([
    expect.objectContaining({ block_id: 'b', week: null, weekday: 1, position: 0, title: 'Gimnasio' }),
    expect.objectContaining({ block_id: 'b', week: null, weekday: 4, position: 3 }),
  ])
  expect(api.saveSessionExercise).toHaveBeenCalledTimes(2)
})

test('si falla el segundo día, se quita la copia del primero: reintentar no la duplica', async () => {
  api.saveSession.mockResolvedValueOnce({ id: 'martes' }).mockRejectedValueOnce(new Error('sin red'))
  await expect(copyTo(detail, session, [1, 3], block, null)).rejects.toThrow('sin red')
  expect(api.deleteSession.mock.calls).toEqual([['martes']])
})
