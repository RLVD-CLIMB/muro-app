import { setCacheOwner } from '../data/offlineCache.ts'
import type { ExerciseLog, SessionLog } from '../data/training.ts'

const m = vi.hoisted(() => ({
  session: vi.fn(), saveDoneSession: vi.fn(), deleteSessionMarks: vi.fn(), saveExerciseLog: vi.fn(), getPlan: vi.fn(), getAthlete: vi.fn(), applyOpinions: vi.fn(),
}))
vi.mock('../data/supabase.ts', () => ({ supabase: { auth: { getSession: m.session } } }))
vi.mock('../data/training.ts', () => m)
vi.mock('./applyOpinions.ts', () => ({ applyOpinions: m.applyOpinions }))
const { pendingSessions, withPending } = await import('./pendingSessions.ts')

const log = { plan_id: 'p', plan_session_id: 's', week: 2, scheduled_date: '2026-12-23', date: '2026-12-23', done: true, partial: false, rpe: 6, comment: 'Bien' }
const mark = { id: 'm1', session_exercise_id: 'e', exercise_id: 'x', date: '2026-12-23', value: 20, rpe: 6, note: '' }
const row = { log, marks: [mark] }
const refused = (code: string) => Object.assign(new Error('No se pudo guardar'), { cause: { message: 'x', code } })
const online = (yes: boolean) => vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(yes)

beforeEach(() => {
  vi.resetAllMocks()
  localStorage.clear()
  setCacheOwner('ana')
  m.session.mockResolvedValue({ data: { session: { user: { id: 'ana' } } } })
  m.saveDoneSession.mockResolvedValue({ id: 'L' })
  m.saveExerciseLog.mockResolvedValue({})
  online(true)
})
afterEach(() => { vi.restoreAllMocks() })

test('sin cobertura la sesión se queda en el móvil y se envía entera al volver', async () => {
  online(false)
  expect(await pendingSessions.send(row)).toBe('pendiente')
  expect(m.saveDoneSession).not.toHaveBeenCalled()
  online(true)
  expect(await pendingSessions.flush()).toEqual({ sent: 1, refused: 0 })
  expect(m.saveDoneSession).toHaveBeenCalledWith(log)
  expect(m.deleteSessionMarks).toHaveBeenCalledWith('L')
  expect(m.saveExerciseLog).toHaveBeenCalledWith({ ...mark, session_log_id: 'L' })
  expect(pendingSessions.list()).toEqual([])
})

test('si la red cae a mitad, espera entera; el error de la red viene dentro del de la app', async () => {
  m.saveExerciseLog.mockRejectedValueOnce(Object.assign(new Error('No se pudo guardar'), { cause: { message: 'TypeError: Failed to fetch', code: '' } }))
  expect(await pendingSessions.send(row)).toBe('pendiente')
  expect(pendingSessions.list()).toEqual([row])
})

test('acabarla después de dejarla a medias sustituye a la que esperaba', async () => {
  online(false)
  await pendingSessions.send({ log: { ...log, done: false, partial: true }, marks: [] })
  await pendingSessions.send(row)
  expect(pendingSessions.list()).toEqual([row])
  // Y si la buena llega directamente, la vieja ya no se envía encima
  online(true)
  expect(await pendingSessions.send(row)).toBeUndefined()
  expect(pendingSessions.list()).toEqual([])
})

test('una marca que ya había llegado no es un error, y la de un ejercicio quitado del plan se guarda suelta', async () => {
  m.saveExerciseLog.mockRejectedValueOnce(refused('23505')).mockRejectedValueOnce(refused('23503'))
  expect(await pendingSessions.send({ log, marks: [mark, { ...mark, id: 'm2' }] })).toBeUndefined()
  expect(m.saveExerciseLog).toHaveBeenLastCalledWith({ ...mark, id: 'm2', session_exercise_id: null, session_log_id: 'L' })
})

test('si el entrenador quitó esa sesión del plan, lo entrenado no se pierde', async () => {
  m.saveDoneSession.mockRejectedValueOnce(refused('42501'))
  expect(await pendingSessions.send(row)).toBeUndefined()
  expect(m.saveDoneSession).toHaveBeenLastCalledWith({ ...log, plan_id: null, plan_session_id: null })
})

test('otro fallo de la base se dice, y no se queda en la cola', async () => {
  m.saveDoneSession.mockRejectedValue(refused('22001'))
  await expect(pendingSessions.send(row)).rejects.toMatchObject({ code: '22001' })
  expect(pendingSessions.list()).toEqual([])
})

test('«me molesta» se aplica al plan como está al enviarla, no como estaba en el gimnasio', async () => {
  const detail = { plan: { id: 'p' } }
  const athlete = { planId: 'p', answers: {} }
  m.getPlan.mockResolvedValue(detail)
  m.getAthlete.mockResolvedValue(athlete)
  const said = [{ exerciseId: 'x', name: 'Plancha', opinion: 'molesta' as const }]
  await pendingSessions.send({ ...row, said })
  expect(m.applyOpinions).toHaveBeenCalledWith(detail, athlete, said)
})

test('lo que espera se ve ya hecho en su plan, en lugar de lo guardado; no en el de otra persona', async () => {
  online(false)
  await pendingSessions.send(row)
  const old = { ...log, id: 'viejo', done: false, partial: true } as SessionLog
  const other = { ...log, id: 'otra', week: 1 } as SessionLog
  const oldMark = { ...mark, id: 'm0', client_id: 'ana', session_log_id: 'viejo' } as ExerciseLog
  const seen = withPending('ana', [old, other], [oldMark])
  expect(seen.logs).toEqual([other, { ...log, id: 'viejo' }])
  expect(seen.marks).toEqual([{ ...mark, client_id: 'ana', session_log_id: 'viejo' }])
  expect(withPending('beto', [old], [oldMark])).toEqual({ logs: [old], marks: [oldMark] })
})

test('un envío a medias que se rinde tarde no pisa a la sesión ya terminada', async () => {
  vi.useFakeTimers()
  let late = (_: { id: string }) => {}
  const half = { log: { ...log, done: false, partial: true }, marks: [] }
  m.saveDoneSession.mockReturnValueOnce(new Promise(() => {}))
  const slow = pendingSessions.send(half)
  expect(await pendingSessions.send(row)).toBeUndefined()
  await vi.advanceTimersByTimeAsync(12_000)
  await slow
  expect(pendingSessions.list()).toEqual([])

  // Y al revés: si la terminada está esperando, que llegue la vieja no la quita
  m.saveDoneSession.mockReturnValueOnce(new Promise((done) => { late = done }))
  const older = pendingSessions.send(half)
  online(false)
  expect(await pendingSessions.send(row)).toBe('pendiente')
  late({ id: 'L' })
  await older
  expect(pendingSessions.list()).toEqual([row])
  vi.useRealTimers()
})
