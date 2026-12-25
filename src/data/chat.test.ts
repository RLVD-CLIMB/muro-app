type Handler = (p: { new: Record<string, unknown> }) => void
const h = vi.hoisted(() => ({
  me: 'k', calls: [] as unknown[][], results: [] as { data: unknown; error: unknown }[], rpc: vi.fn(), remove: vi.fn(async (..._a: unknown[]) => ({ error: null })),
  upload: vi.fn(async (..._a: unknown[]) => ({ error: null })),
  channels: [] as { name: string; opts: unknown; on: { type: string; filter: { event: string; table?: string }; cb: (p: unknown) => void }[]; sent: unknown[]; status?: (s: string) => void }[],
}))
vi.mock('./supabase.ts', () => {
  const from = (table: string) => {
    h.calls.push(['from', table])
    const q: Record<string, unknown> = { then: (ok: (r: unknown) => void) => ok(h.results.shift() ?? { data: [], error: null }) }
    for (const f of ['select', 'eq', 'neq', 'lt', 'in', 'order', 'limit', 'insert', 'upsert', 'single']) q[f] = (...a: unknown[]) => { h.calls.push([f, ...a]); return q }
    return q
  }
  const channel = (name: string, opts?: unknown) => {
    const c = { name, opts, on: [] as never[], sent: [] as unknown[], status: undefined as ((s: string) => void) | undefined }
    h.channels.push(c)
    const api = { on: (type: string, filter: never, cb: never) => { c.on.push({ type, filter, cb } as never); return api }, subscribe: (cb?: (s: string) => void) => { c.status = cb; return api }, send: async (m: unknown) => { c.sent.push(m) } }
    return api
  }
  return { supabase: { from, rpc: h.rpc, channel, removeChannel: vi.fn(), realtime: { setAuth: vi.fn(async () => {}) }, storage: { from: () => ({ remove: h.remove, upload: h.upload }) }, auth: { getSession: async () => ({ data: { session: h.me ? { user: { id: h.me } } : null } }) } } }
})
import { deleteMessage, deliver, editMessage, listLastMessages, listMessages, PAGE, sendMessage, watchChat, watchInbox } from './chat.ts'
import { OtherAccount } from './outbox.ts'

beforeEach(() => { h.me = 'k'; h.upload.mockClear(); h.calls.length = 0; h.results.length = 0; h.channels.length = 0; h.rpc.mockReset().mockResolvedValue({ error: null }); h.remove.mockClear() })
afterEach(() => { vi.useRealTimers() })
const out = { id: 'm', coach_id: 'k', client_id: 'c', sender_id: 'k', session_log_id: null, body: 'Hola', reply_to: 'v', at_second: 2.4, files: [], created_at: '', state: 'subiendo' as const }
const live = (table: string) => h.channels.flatMap((c) => c.on).find((o) => o.filter.table === table)!.cb as Handler

test('se piden los últimos 50, y los anteriores a uno', async () => {
  h.results.push({ data: [{ id: 'b' }, { id: 'a' }], error: null })
  expect((await listMessages('k', 'c')).map((m) => m.id)).toEqual(['a', 'b'])
  expect(h.calls).toContainEqual(['limit', PAGE])
  expect(h.calls.some(([f]) => f === 'lt')).toBe(false)
  await listMessages('k', 'c', '2027-01-01T10:00:00Z')
  expect(h.calls).toContainEqual(['lt', 'created_at', '2027-01-01T10:00:00Z'])
})

test('la lista de conversaciones: lo último de cada una', async () => {
  const m = (id: string, coach_id: string, client_id: string) => ({ id, coach_id, client_id })
  h.results.push({ data: [m('3', 'k', 'a'), m('2', 'k', 'b'), m('1', 'k', 'a')], error: null })
  expect((await listLastMessages()).map((x) => x.id)).toEqual(['3', '2'])
})

test('enviar manda el identificador, a qué responde y el segundo; si ya había llegado, lo lee', async () => {
  h.results.push({ data: { id: 'm' }, error: null })
  await deliver(out)
  expect(h.calls.find(([f]) => f === 'insert')![1]).toEqual({ id: 'm', coach_id: 'k', client_id: 'c', session_log_id: null, body: 'Hola', reply_to: 'v', at_second: 2.4, attachments: [] })
  h.results.push({ data: null, error: { code: '23505', message: 'duplicate key' } }, { data: { id: 'm', body: 'Hola' }, error: null })
  expect(await deliver(out)).toMatchObject({ id: 'm', body: 'Hola' })
  h.results.push({ data: null, error: { code: '42501', message: 'row-level security' } })
  await expect(deliver(out)).rejects.toMatchObject({ code: '42501' })
})

test('cancelado mientras subía: no se guarda y se borra lo subido', async () => {
  const files = [{ blob: new Blob(['x'], { type: 'image/jpeg' }), meta: { kind: 'image' as const } }]
  await expect(deliver({ ...out, files }, () => false)).rejects.toThrow()
  expect(h.upload).toHaveBeenCalledWith('k/c/m-0.jpg', files[0]!.blob, { contentType: 'image/jpeg' })
  expect(h.remove).toHaveBeenCalledWith(['k/c/m-0.jpg'])
  expect(h.calls.some(([f]) => f === 'insert')).toBe(false)
})

test('eliminar un mensaje con foto borra también el archivo, y si la base no deja, no', async () => {
  const photo = { id: 'm', attachments: [{ path: 'k/c/a.jpg', kind: 'image' }] } as never
  await deleteMessage(photo)
  expect(h.rpc).toHaveBeenCalledWith('delete_message', { m: 'm' })
  expect(h.remove).toHaveBeenCalledWith(['k/c/a.jpg'])
  h.remove.mockClear()
  h.rpc.mockResolvedValue({ error: { message: 'x', code: '42501' } })
  await expect(deleteMessage(photo)).rejects.toThrow()
  expect(h.remove).not.toHaveBeenCalled()
})

test('en vivo: solo esta conversación, lo nuevo y lo cambiado, y hasta dónde ha leído cada uno', () => {
  const on = { message: vi.fn(), read: vi.fn(), typing: vi.fn(), back: vi.fn() }
  watchChat('k', 'c', on)
  live('messages')({ new: { id: '1', coach_id: 'k', client_id: 'c' } })
  live('messages')({ new: { id: '2', coach_id: 'otro', client_id: 'c' } })
  live('messages')({ new: {} })
  expect(on.message.mock.calls).toEqual([[{ id: '1', coach_id: 'k', client_id: 'c' }]])
  live('message_reads')({ new: { user_id: 'c', coach_id: 'k', client_id: 'c', read_at: 'x' } })
  expect(on.read).toHaveBeenCalledWith('c', 'x')
})

test('«escribiendo…» va por un canal privado, sin repetirse, y se apaga solo', () => {
  vi.useFakeTimers()
  const on = { message: vi.fn(), read: vi.fn(), typing: vi.fn(), back: vi.fn() }
  const chat = watchChat('k', 'c', on), channel = h.channels.find((c) => c.name === 'escribiendo:k:c')!
  expect(channel.opts).toMatchObject({ config: { private: true } })
  chat.typing('escribiendo'); chat.typing('escribiendo')
  expect(channel.sent).toHaveLength(1)
  vi.advanceTimersByTime(2_100)
  chat.typing('escribiendo'); chat.typing(null); chat.typing(null)
  expect(channel.sent).toHaveLength(3)
  channel.on[0]!.cb({ payload: { what: 'escribiendo' } })
  expect(on.typing).toHaveBeenLastCalledWith('escribiendo')
  vi.advanceTimersByTime(4_000)
  expect(on.typing).toHaveBeenLastCalledWith(null)
  chat.stop()
})

test('al volver la app a primer plano, o al reconectar, se pide lo que falta', () => {
  const on = { message: vi.fn(), read: vi.fn(), typing: vi.fn(), back: vi.fn() }
  const chat = watchChat('k', 'c', on), status = h.channels.find((c) => c.name === 'chat:k:c')!.status!
  // También la primera vez: entre leer y quedar a la escucha puede haber llegado algo, o haberse abierto sin red
  status('SUBSCRIBED')
  expect(on.back).toHaveBeenCalledTimes(1)
  document.dispatchEvent(new Event('visibilitychange'))
  expect(on.back).toHaveBeenCalledTimes(2)
  status('CHANNEL_ERROR'); status('SUBSCRIBED')
  expect(on.back).toHaveBeenCalledTimes(3)
  chat.stop()
  document.dispatchEvent(new Event('visibilitychange'))
  expect(on.back).toHaveBeenCalledTimes(3)
})

test('la bandeja se vuelve a mirar al conectar y al reconectar: lo que llegó mientras tanto no se pierde', () => {
  const cb = vi.fn(), stop = watchInbox(cb), status = h.channels.find((c) => c.name.startsWith('buzon:'))!.status!
  status('SUBSCRIBED')
  expect(cb).toHaveBeenCalledTimes(1)
  status('CHANNEL_ERROR'); status('SUBSCRIBED')
  expect(cb).toHaveBeenCalledTimes(2)
  stop()
})

test('un mensaje no sale nunca con la sesión de otra persona, ni aunque cambie mientras sube', async () => {
  const files = [{ blob: new Blob(['x'], { type: 'image/jpeg' }), meta: { kind: 'image' as const } }]
  for (h.me of ['c', '']) await expect(deliver({ ...out, files })).rejects.toBeInstanceOf(OtherAccount)
  expect(h.upload).not.toHaveBeenCalled()
  h.me = 'k'
  h.upload.mockImplementationOnce(async () => { h.me = 'c'; return { error: null } })
  await expect(deliver({ ...out, files })).rejects.toBeInstanceOf(OtherAccount)
  expect(h.calls.some(([f]) => f === 'insert')).toBe(false)
})

test('sin red, editar no dice que «ya no se puede»', async () => {
  h.rpc.mockResolvedValue({ error: { message: 'TypeError: Failed to fetch' } })
  await expect(editMessage('m', 'x')).rejects.toThrow('Sin conexión: el cambio no se ha guardado')
  h.rpc.mockResolvedValue({ error: { message: 'x', code: '42501' } })
  await expect(editMessage('m', 'x')).rejects.toThrow('Ese mensaje ya no se puede cambiar')
})

test('lo invisible que se pega con un teléfono no impide enviarlo', async () => {
  await sendMessage('k', 'c', ' \u202a+34 600\u202c 👨‍👩‍👧 ')
  expect(h.calls.find(([f]) => f === 'insert')![1]).toMatchObject({ body: '+34 600 👨‍👩‍👧' })
})
