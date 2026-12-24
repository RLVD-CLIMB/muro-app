import { setCacheOwner } from './offlineCache.ts'

const m = vi.hoisted(() => ({ insert: vi.fn(), session: vi.fn() }))
vi.mock('./supabase.ts', () => ({ supabase: { from: () => ({ insert: m.insert }), auth: { getSession: m.session } } }))
const { forgetRefused, pendingAscents, refusedAscents, sendAscent, sendPending } = await import('./pendingAscents.ts')

const row = (id: string) => ({ id, problem_id: 'p', stars: 4, grade: 10, attempts: 2, climbed_on: '2026-12-23', note: '' })
const noNetwork = { error: { message: 'TypeError: Load failed', code: '' } }
const online = (yes: boolean) => vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(yes)

beforeEach(() => {
  vi.resetAllMocks()
  localStorage.clear()
  setCacheOwner('ana')
  m.session.mockResolvedValue({ data: { session: { user: { id: 'ana' } } } })
  online(true)
})
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers() })

test('sin conexión se guarda sin llamar a la base, y al volver se envía con su fecha', async () => {
  online(false)
  expect(await sendAscent(row('a'))).toBe('pendiente')
  expect(m.insert).not.toHaveBeenCalled()
  expect(await sendPending()).toEqual({ sent: 0, refused: 0 })
  online(true)
  m.insert.mockResolvedValue({ error: null })
  expect(await sendPending()).toEqual({ sent: 1, refused: 0 })
  expect(m.insert).toHaveBeenCalledWith(row('a'))
  expect(pendingAscents()).toEqual([])
})

test('si la red falla o se queda colgada, también se guarda', async () => {
  m.insert.mockResolvedValueOnce(noNetwork)
  expect(await sendAscent(row('a'))).toBe('pendiente')
  vi.useFakeTimers()
  m.insert.mockReturnValueOnce(new Promise(() => {}))
  const sent = sendAscent(row('b'))
  await vi.advanceTimersByTimeAsync(12_000)
  expect(await sent).toBe('pendiente')
  expect(pendingAscents().map((p) => p.id)).toEqual(['a', 'b'])
})

test('si ya había llegado (id repetido), cuenta como enviada', async () => {
  m.insert.mockResolvedValue({ error: { message: 'duplicate key', code: '23505' } })
  expect(await sendAscent(row('a'))).toBeUndefined()
})

test('lo que la base rechaza no se guarda: se dice al momento', async () => {
  m.insert.mockResolvedValue({ error: { message: 'La versión está archivada y es de solo lectura', code: '42501' } })
  await expect(sendAscent(row('a'))).rejects.toMatchObject({ code: '42501' })
  expect(pendingAscents()).toEqual([])
})

test('al enviar: lo rechazado sale de la lista, un fallo suelto se queda para luego', async () => {
  online(false)
  for (const id of ['a', 'b', 'c']) await sendAscent(row(id))
  online(true)
  m.insert.mockResolvedValueOnce({ error: { message: 'x', code: '23503' } }).mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: { message: 'JWT expired', code: 'PGRST301' } })
  expect(await sendPending()).toEqual({ sent: 1, refused: 1 })
  expect(pendingAscents().map((p) => p.id)).toEqual(['c'])
})

test('lo de una cuenta no lo envía otra, ni se intenta con la sesión caducada', async () => {
  online(false)
  await sendAscent(row('a'))
  online(true)
  setCacheOwner('beto')
  expect(pendingAscents()).toEqual([])
  setCacheOwner('ana')
  m.session.mockResolvedValue({ data: { session: null } })
  expect(await sendPending()).toEqual({ sent: 0, refused: 0 })
  expect(m.insert).not.toHaveBeenCalled()
  expect(pendingAscents()).toHaveLength(1)
})

test('lo rechazado al enviar se guarda aparte, con su nombre, hasta que se lee', async () => {
  online(false)
  await sendAscent({ ...row('a'), name: 'Techo' })
  online(true)
  m.insert.mockResolvedValue({ error: { message: 'La versión está archivada y es de solo lectura', code: '42501' } })
  await sendPending()
  // El nombre es para la pantalla: la base no lo conoce
  expect(m.insert).toHaveBeenCalledWith(row('a'))
  expect(pendingAscents()).toEqual([])
  expect(refusedAscents()).toEqual([{ ...row('a'), name: 'Techo' }])
  setCacheOwner('beto')
  expect(refusedAscents()).toEqual([])
  setCacheOwner('ana')
  forgetRefused()
  expect(refusedAscents()).toEqual([])
})

test('con la memoria del navegador llena, lo apuntado vale más que la copia de lectura', async () => {
  localStorage.setItem('sw-cache:ana:muro', 'x')
  const write = Storage.prototype.setItem
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k, v) {
    if (localStorage.getItem('sw-cache:ana:muro')) throw new DOMException('lleno', 'QuotaExceededError')
    write.call(this, k, v)
  })
  online(false)
  expect(await sendAscent(row('a'))).toBe('pendiente')
  expect(pendingAscents()).toHaveLength(1)
})
