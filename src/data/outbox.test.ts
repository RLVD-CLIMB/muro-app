import type { Message } from '../lib/chat.ts'
import { createOutbox, deviceStore, MediaError, OtherAccount, type Note, type Outgoing } from './outbox.ts'

const saved = new Map<string, Outgoing>()
const store = { all: async () => [...saved.values()].map((o) => ({ ...o })), put: async (o: Outgoing) => { saved.set(o.id, { ...o }) }, delete: async (id: string) => { saved.delete(id) } }
const message = (id: string, x: Partial<Outgoing> = {}): Outgoing => ({ id, coach_id: 'k', client_id: 'c', sender_id: 'c', session_log_id: null, body: id, reply_to: null, at_second: null, files: [], created_at: '2027-01-01T10:00:00Z', state: 'pendiente', ...x })
const online = (yes: boolean) => vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(yes)
const deliver = vi.fn<(o: Outgoing, wanted: () => boolean, note: Note) => Promise<Message>>()
const arrived = (id: string) => ({ id }) as Message
const settle = () => new Promise((r) => setTimeout(r))
const open = async (me = 'c') => { const box = createOutbox(store, deliver); await box.open(me); return box }
const states = (box: { list(c: string, k: string): Outgoing[] }) => box.list('k', 'c').map((o) => `${o.id} ${o.state}`)

beforeEach(() => { saved.clear(); deliver.mockReset(); deliver.mockImplementation(async (o) => arrived(o.id)); online(true) })
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers() })

test('con conexión se envía al momento y avisa con el mensaje ya guardado', async () => {
  const box = await open(), heard: (Message | undefined)[] = []
  box.subscribe((m) => heard.push(m))
  box.add(message('a'))
  expect(states(box)).toEqual(['a subiendo'])
  await settle()
  expect(states(box)).toEqual([])
  expect(saved.size).toBe(0)
  expect(heard.at(-1)).toEqual({ id: 'a' })
})

test('sin conexión espera, y al volver sale en el orden en que se escribió', async () => {
  online(false)
  const box = await open()
  box.add(message('a')); box.add(message('b'))
  await settle()
  expect(deliver).not.toHaveBeenCalled()
  expect(states(box)).toEqual(['a pendiente', 'b pendiente'])
  online(true)
  await box.flush()
  expect(deliver.mock.calls.map(([o]) => o.id)).toEqual(['a', 'b'])
  expect(saved.size).toBe(0)
})

test('si la red falla a media subida vuelve a esperar; si la base lo rechaza, falla y no insiste', async () => {
  const box = await open()
  deliver.mockRejectedValueOnce(new TypeError('Failed to fetch')).mockRejectedValueOnce({ message: 'new row violates row-level security policy', code: '42501' })
  box.add(message('a')); await settle()
  box.add(message('b')); await settle()
  expect(states(box)).toEqual(['a pendiente', 'b fallo'])
  await box.flush()
  expect(deliver.mock.calls.map(([o]) => o.id)).toEqual(['a', 'b', 'a'])
  expect(states(box)).toEqual(['b fallo'])
  box.retry('b'); await settle()
  expect(states(box)).toEqual([])
})

test('la red puede venir dentro del error que se enseña', async () => {
  const box = await open()
  deliver.mockRejectedValueOnce(new Error('No se pudo subir la foto', { cause: new TypeError('Load failed') }))
  box.add(message('a')); await settle()
  expect(states(box)).toEqual(['a pendiente'])
})

test('un texto que se queda colgado no espera para siempre; un archivo grande, sí', async () => {
  const box = await open()
  vi.useFakeTimers()
  deliver.mockReturnValue(new Promise(() => {}))
  box.add(message('a')); box.add(message('v', { files: [{ blob: new Blob(['x']), meta: { kind: 'video' } }] }))
  await vi.advanceTimersByTimeAsync(15_000)
  expect(states(box)).toEqual(['a pendiente', 'v subiendo'])
})

test('lo que estaba subiendo al cerrar la app se reintenta con el mismo identificador', async () => {
  await store.put(message('a', { state: 'subiendo', files: [{ blob: new Blob(['x']), meta: { kind: 'image' } }] }))
  const box = await open()
  expect(states(box)).toEqual(['a pendiente'])
  await box.flush()
  expect(deliver.mock.calls[0]![0]).toMatchObject({ id: 'a', files: [{ meta: { kind: 'image' } }] })
})

test('no se manda dos veces aunque se pida a la vez', async () => {
  const box = await open()
  let done!: (m: Message) => void
  deliver.mockReturnValueOnce(new Promise((r) => { done = r }))
  box.add(message('a'))
  void box.flush(); void box.flush(); box.retry('a')
  await settle()
  expect(deliver).toHaveBeenCalledTimes(1)
  done(arrived('a')); await settle()
  expect(states(box)).toEqual([])
})

test('cancelar a media subida: quien lo envía se entera y no lo guarda', async () => {
  const box = await open()
  let wanted!: () => boolean
  deliver.mockImplementationOnce((_o, w) => { wanted = w; return new Promise(() => {}) })
  box.add(message('a'))
  expect(wanted()).toBe(true)
  box.cancel('a')
  expect(wanted()).toBe(false)
})

test('enseña cuánto lleva, y guarda el vídeo ya reducido para no repetirlo si hay que volver a subirlo', async () => {
  const box = await open(), big = { blob: new Blob(['original']), meta: { kind: 'video' as const }, cut: { from: 0, to: 60 } }, small = { blob: new Blob(['x']), meta: { kind: 'video' as const } }
  let note!: Note, no!: (e: Error) => void
  deliver.mockImplementationOnce((_o, _w, n) => { note = n; return new Promise((_ok, f) => { no = f }) })
  const seen: (number | undefined)[] = []
  box.add(message('v', { files: [big] })); box.subscribe(() => seen.push(box.list('k', 'c')[0]?.progress))
  for (const progress of [0.101, 0.102, 0.35]) note({ progress })
  expect(seen).toEqual([0.1, 0.35])
  expect(saved.get('v')!.progress).toBeUndefined()
  note({ files: [small] }); expect(saved.get('v')!.files).toEqual([small])
  no(new Error('No se pudo subir el vídeo', { cause: new Error('network') })); await settle()
  expect(states(box)).toEqual(['v pendiente'])
  await box.flush()
  expect(deliver.mock.calls.at(-1)![0].files).toEqual([small])
})

test('si no cabe, se guarda el motivo para enseñarlo, y al reintentar se quita', async () => {
  const box = await open()
  deliver.mockRejectedValueOnce(new MediaError('Has llegado a tu tope de 1 GB.')).mockReturnValueOnce(new Promise(() => {}))
  box.add(message('v')); await settle()
  expect(box.list('k', 'c')[0]).toMatchObject({ state: 'fallo', why: 'Has llegado a tu tope de 1 GB.' })
  box.retry('v'); expect(box.list('k', 'c')[0]!.why).toBeUndefined()
})

test('cancelar lo quita, aunque llegue después', async () => {
  const box = await open()
  let done!: (m: Message) => void
  deliver.mockReturnValueOnce(new Promise((r) => { done = r }))
  box.add(message('a'))
  box.cancel('a')
  expect(states(box)).toEqual([])
  done(arrived('a')); await settle()
  expect(saved.size).toBe(0)
})

test('lo de una cuenta no lo ve ni lo envía otra', async () => {
  online(false)
  const mine = await open('c')
  mine.add(message('a')); await settle()
  online(true)
  const other = await open('k')
  await other.flush()
  expect(states(other)).toEqual([])
  expect(deliver).not.toHaveBeenCalled()
  expect(saved.size).toBe(1)
})

test('con la sesión de otra persona, o sin sesión, no falla: espera a que vuelva la suya', async () => {
  const box = await open()
  deliver.mockRejectedValueOnce(new OtherAccount())
  box.add(message('a')); await settle()
  expect(states(box)).toEqual(['a pendiente'])
  await box.flush()
  expect(states(box)).toEqual([])
})

test('si el iPhone cierra el almacén con la app dormida, se abre otra vez', async () => {
  const kept: unknown[] = []
  let opened = 0
  const later = <T extends object>(o: T, name: string) => { setTimeout(() => (o as Record<string, () => void>)[name]?.()); return o }
  const base = (n: number) => ({
    transaction() {
      if (n === 1) throw new DOMException('closing', 'InvalidStateError')
      return later({ objectStore: () => ({ put: (o: unknown) => { kept.push(o); return { result: 'a' } } }) }, 'oncomplete')
    },
  })
  vi.stubGlobal('indexedDB', { open: () => later({ result: base(++opened) }, 'onsuccess') })
  await deviceStore().put(message('a'))
  expect([opened, kept.length]).toEqual([2, 1])
  vi.unstubAllGlobals()
})
