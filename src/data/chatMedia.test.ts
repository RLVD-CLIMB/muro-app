const h = vi.hoisted(() => ({ invoke: vi.fn(), signed: vi.fn(), remove: vi.fn(async (..._a: unknown[]) => ({ error: null })), video: vi.fn() }))
vi.mock('./supabase.ts', () => ({ supabase: { functions: { invoke: h.invoke }, storage: { from: () => ({ createSignedUrls: h.signed, remove: h.remove }) } } }))
vi.mock('../lib/media/compress.ts', () => ({ prepareVideo: h.video }))
import { MediaError } from './outbox.ts'
import { chatMediaUrls, prepareChatFile, reduceVideos, removeChatMedia, uploadChatFiles } from './chatMedia.ts'

const file = (name: string, type: string) => new File(['x'], name, { type })
const m = { id: 'm', coach_id: 'k', client_id: 'c' }
const jpg = new Blob(['foto'], { type: 'image/jpeg' }), mp4 = new Blob(['vídeo largo'], { type: 'video/mp4' })
const yes = () => true

/** Un XMLHttpRequest que se maneja a mano */
class Xhr {
  static all: Xhr[] = []
  static auto = 200
  upload: { onprogress?: (e: { loaded: number }) => void } = {}
  onload?: () => void; onerror?: () => void; onabort?: () => void
  status = 0; url = ''; type = ''; body?: Blob
  constructor() { Xhr.all.push(this) }
  open(_m: string, url: string) { this.url = url }
  setRequestHeader(_k: string, v: string) { this.type = v }
  send(b: Blob) { this.body = b; if (Xhr.auto) queueMicrotask(() => { this.upload.onprogress?.({ loaded: b.size }); this.end(Xhr.auto) }) }
  end(status: number) { this.status = status; if (status) this.onload?.(); else this.onerror?.() }
  abort() { this.onabort?.() }
}
beforeEach(() => {
  Xhr.all = []; Xhr.auto = 200; vi.stubGlobal('XMLHttpRequest', Xhr); for (const f of Object.values(h)) f.mockClear()
  h.invoke.mockImplementation(async (_n: string, { body }: { body: { files: { n: number; kind: string }[] } }) => ({ error: null, data: body.files?.map((f) => ({ n: f.n, kind: f.kind, path: `${f.kind === 'video' ? 'v60' : 'fijo'}/k/c/m/${f.n}${f.kind === 'poster' ? '-p' : ''}`, url: `https://r2/${f.kind}${f.n}` })) }))
})
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })
const refuse = (status: number, body: object) => h.invoke.mockImplementation(async () => ({ data: null, error: Object.assign(new Error('Edge Function returned a non-2xx status code'), { context: new Response(JSON.stringify(body), { status }) }) }))

test('lo que el almacén no admite se dice al elegirlo, no después de enviarlo', async () => {
  // Una foto que este móvil no sabe abrir tampoco la abriría el otro
  await expect(prepareChatFile(file('a.heic', 'image/heic'))).rejects.toThrow('Este móvil no puede abrir esa foto')
  await expect(prepareChatFile(file('a.pdf', 'application/pdf'))).rejects.toThrow()
  // Sin poder reducirla iría la original, con el lugar donde se hizo dentro
  await expect(prepareChatFile(file('a.jpg', 'image/jpeg'))).rejects.toThrow('Este móvil no puede abrir esa foto')
})
test('un vídeo se ve al momento y se reduce al enviarlo, con su portada', async () => {
  const v = await prepareChatFile(file('v.mov', 'video/quicktime'))
  expect(v).toMatchObject({ meta: { kind: 'video' }, cut: { from: 0, to: 60 } })
  h.video.mockImplementation(async (_f, _r, progress) => { progress(0.5); return { blob: mp4, poster: jpg, w: 720, h: 1280, seconds: 12.34 } })
  const seen: number[] = []
  const [ready] = await reduceVideos([v], yes, (p) => seen.push(p))
  expect(h.video.mock.calls[0]!.slice(0, 2)).toEqual([v.blob, { from: 0, to: 60 }])
  expect(ready).toEqual({ blob: mp4, poster: jpg, meta: { kind: 'video', w: 720, h: 1280, seconds: 12.3 } })
  expect(seen).toEqual([0.5])
})
test('cancelar mientras se reduce lo corta; si el móvil no sabe, dice por qué', async () => {
  const v = await prepareChatFile(file('v.mov', 'video/quicktime'))
  h.video.mockImplementation(async (_f, _r, progress, signal: AbortSignal) => { progress(0.1); signal.throwIfAborted(); return {} })
  await expect(reduceVideos([v], () => false, () => {})).rejects.toMatchObject({ name: 'AbortError' })
  h.video.mockRejectedValue(new Error('Este móvil no puede recortar el vídeo.'))
  await expect(reduceVideos([v], yes, () => {})).rejects.toBeInstanceOf(MediaError)
})
test('subir: pide sitio diciendo qué y cuánto, sube cada cosa a su dirección y apunta cuándo caduca el vídeo', async () => {
  vi.useFakeTimers({ now: Date.parse('2027-01-01T10:00:00Z'), toFake: ['Date'] })
  const seen: number[] = []
  const got = await uploadChatFiles(m, [{ blob: mp4, poster: jpg, meta: { kind: 'video', w: 720, h: 1280, seconds: 12.3 } }, { blob: jpg, meta: { kind: 'image' } }], yes, (p) => seen.push(p))
  expect(h.invoke).toHaveBeenCalledWith('archivos', { body: { do: 'subir', message_id: 'm', coach_id: 'k', client_id: 'c', files: [
    { n: 0, kind: 'video', type: 'video/mp4', bytes: mp4.size }, { n: 0, kind: 'poster', type: 'image/jpeg', bytes: jpg.size }, { n: 1, kind: 'image', type: 'image/jpeg', bytes: jpg.size }] } })
  expect(Xhr.all.map((x) => [x.url, x.type, x.body])).toEqual([['https://r2/video0', 'video/mp4', mp4], ['https://r2/poster0', 'image/jpeg', jpg], ['https://r2/image1', 'image/jpeg', jpg]])
  expect(got).toEqual([{ kind: 'video', w: 720, h: 1280, seconds: 12.3, path: 'v60/k/c/m/0', poster: 'fijo/k/c/m/0-p', until: '2027-03-02T10:00:00.000Z' }, { kind: 'image', path: 'fijo/k/c/m/1' }])
  expect(seen.at(-1)).toBe(1)
})
test('si no cabe, llega el motivo; si se cae la red, se sabe que es la red', async () => {
  const go = () => uploadChatFiles(m, [{ blob: jpg, meta: { kind: 'image' as const } }], yes, () => {})
  refuse(400, { code: 'P0001', message: 'Has llegado a tu tope de 1 GB.' })
  await expect(go()).rejects.toMatchObject({ message: 'Has llegado a tu tope de 1 GB.', code: 'P0001' }); await expect(go()).rejects.toBeInstanceOf(MediaError)
  refuse(400, { code: '23505', message: 'Ese mensaje ya está enviado' })
  await expect(go()).rejects.toMatchObject({ code: '23505' }); await expect(go()).rejects.not.toBeInstanceOf(MediaError)
  h.invoke.mockResolvedValue({ data: null, error: Object.assign(new Error('Failed to send a request to the Edge Function'), { context: new TypeError('Load failed') }) })
  await expect(go()).rejects.toMatchObject({ cause: { message: 'Load failed' } })
})
test('subiendo: sin red o con el almacén caído, espera; si lo rechaza, falla; cancelar corta', async () => {
  const go = (wanted = yes) => { const p = uploadChatFiles(m, [{ blob: jpg, meta: { kind: 'image' as const } }], wanted, () => {}); p.catch(() => {}); return p }
  Xhr.auto = 0
  const step = async (p: Promise<unknown>, f: (x: Xhr) => void) => { await vi.waitFor(() => expect(Xhr.all.length).toBe(1)); f(Xhr.all.pop()!); return p }
  await expect(step(go(), (x) => x.end(0))).rejects.toMatchObject({ cause: { message: 'network' } })
  await expect(step(go(), (x) => x.end(503))).rejects.toMatchObject({ cause: { message: 'network' } })
  await expect(step(go(), (x) => x.end(403))).rejects.toMatchObject({ message: 'No se pudo subir la foto', cause: { message: 'R2 403' } })
  await expect(step(go(() => false), (x) => x.upload.onprogress!({ loaded: 1 }))).rejects.toMatchObject({ name: 'AbortError' })
})
test('ver: los de antes salen de su almacén y los nuevos de R2', async () => {
  h.signed.mockResolvedValue({ error: null, data: [{ path: 'k/c/a.jpg', signedUrl: 'https://antes/a' }] }); h.invoke.mockResolvedValue({ error: null, data: { 'v60/k/c/m/0.mp4': 'https://r2/0' } })
  expect(await chatMediaUrls(['k/c/a.jpg', 'v60/k/c/m/0.mp4'])).toEqual({ 'k/c/a.jpg': 'https://antes/a', 'v60/k/c/m/0.mp4': 'https://r2/0' })
  expect(h.signed).toHaveBeenCalledWith(['k/c/a.jpg'], 3600); expect(h.invoke).toHaveBeenCalledWith('archivos', { body: { do: 'ver', paths: ['v60/k/c/m/0.mp4'] } })
  h.signed.mockClear(); await chatMediaUrls(['fijo/k/c/m/0.jpg']); expect(h.signed).not.toHaveBeenCalled()
})
test('ver: la función admite 200 de una vez; si hay más, se piden por partes', async () => {
  h.invoke.mockImplementation(async (_n: string, { body }: { body: { paths: string[] } }) => ({ error: null, data: Object.fromEntries(body.paths.map((p) => [p, `u/${p}`])) }))
  expect(Object.keys(await chatMediaUrls(Array.from({ length: 450 }, (_, i) => `fijo/${i}`)))).toHaveLength(450)
  expect(h.invoke.mock.calls.map(([, { body }]) => body.paths.length)).toEqual([200, 200, 50])
})
test('ver: si un almacén falla, se ve lo del otro', async () => {
  h.signed.mockResolvedValue({ error: null, data: [{ path: 'k/c/a.jpg', signedUrl: 'https://antes/a' }] }); refuse(503, { message: 'aún no' })
  expect(await chatMediaUrls(['k/c/a.jpg', 'v60/k/c/m/0.mp4'])).toEqual({ 'k/c/a.jpg': 'https://antes/a' })
  await expect(chatMediaUrls(['v60/k/c/m/0.mp4'])).rejects.toThrow()
})
test('eliminar: los de antes se borran aquí; los de R2 los limpia la función', async () => {
  await removeChatMedia(['k/c/a.jpg', 'fijo/k/c/m/0.jpg'])
  expect(h.remove).toHaveBeenCalledWith(['k/c/a.jpg']); expect(h.invoke).toHaveBeenCalledWith('archivos', { body: { do: 'limpiar' } })
})

test('un tropiezo del servicio no es un no: se vuelve a intentar solo, y no se enseña en inglés', async () => {
  const go = () => uploadChatFiles(m, [{ blob: jpg, meta: { kind: 'image' as const } }], yes, () => {}).then(() => null, (e: Error) => e)
  for (const [status, body] of [[500, { message: 'No se pudo preparar el archivo' }], [503, { code: 'BOOT_ERROR', message: 'Function failed to start' }], [546, { code: 'WORKER_LIMIT', message: 'Function failed' }]] as const) {
    refuse(status, body)
    const e = await go()
    expect(e).not.toBeInstanceOf(MediaError); expect((e!.cause as Error).message).toBe('network')
  }
  refuse(503, { message: 'Las fotos y los vídeos aún no están activados' })
  expect(await go()).toBeInstanceOf(MediaError)
})
