import { handle, type Deps } from './handle.ts'

const R2 = { url: 'https://cuenta.eu.r2.cloudflarestorage.com/almacen', keyId: 'id', secret: 'secreta' }
const video = { n: 0, kind: 'video', type: 'video/mp4', bytes: 9000 }
function setup(over: Partial<Deps> = {}) {
  const user = vi.fn<Deps['user']>(async (name, args) => ({ error: null, data: name === 'reserve_chat_files' ? [{ n: 0, kind: 'video', path: 'v60/a/b/m/0.mp4' }] : (args!.paths as string[]).filter((p) => p.startsWith('fijo/mio')) }))
  const admin = vi.fn<Deps['admin']>(async (name) => ({ error: null, data: name === 'chat_files_to_clean' ? ['fijo/x.jpg', 'fijo/y.jpg'] : null }))
  const web = vi.fn(async (url: string | URL | Request) => new Response(null, { status: String(url).includes('y.jpg') ? 500 : 204 }))
  const waiting: Promise<unknown>[] = []
  const deps: Deps = { user, admin, r2: R2, fetch: web as typeof fetch, later: (p) => { waiting.push(p) }, now: Date.UTC(2026, 11, 24, 17, 30), ...over }
  return { user, admin, web, waiting, ask: async (body: unknown) => { const r = await handle(body, deps); return { status: r.status, body: await r.json() } } }
}

test('subir: firma el tipo y los bytes exactos, por 15 minutos', async () => {
  const s = setup(), r = await s.ask({ do: 'subir', message_id: 'm', coach_id: 'a', client_id: 'b', files: [video] })
  expect(s.user).toHaveBeenCalledWith('reserve_chat_files', { m: 'm', coach: 'a', client: 'b', files: [video] })
  expect(r.body).toEqual([{ n: 0, kind: 'video', path: 'v60/a/b/m/0.mp4', url: expect.any(String) }])
  const url = new URL(r.body[0].url)
  expect(url.origin + url.pathname).toBe(`${R2.url}/v60/a/b/m/0.mp4`)
  expect(url.searchParams.get('X-Amz-SignedHeaders')).toBe('content-length;content-type;host')
  expect(url.searchParams.get('X-Amz-Expires')).toBe('900')
  expect(url.href).not.toContain('secreta')
})
test('otro peso da otra firma', async () => {
  const s = setup(), go = async (bytes: number) => new URL((await s.ask({ do: 'subir', files: [{ ...video, bytes }] })).body[0].url).searchParams.get('X-Amz-Signature')
  expect(await go(9000)).toBe(await go(9000)); expect(await go(9001)).not.toBe(await go(9000))
})
test('si la base dice que no, llega su motivo y no se firma nada', async () => {
  const s = setup({ user: async () => ({ data: null, error: { code: 'P0001', message: 'Has llegado a tu tope de 1 GB.' } }) })
  expect(await s.ask({ do: 'subir', files: [video] })).toEqual({ status: 400, body: { code: 'P0001', message: 'Has llegado a tu tope de 1 GB.' } })
})
test('ver: solo lo que la base dice que es mío; la dirección dura al menos 24 h y no cambia en medio día', async () => {
  const s = setup(), r = await s.ask({ do: 'ver', paths: ['fijo/mio/1.jpg', 'fijo/ajeno/1.jpg'] })
  expect(Object.keys(r.body)).toEqual(['fijo/mio/1.jpg'])
  const p = new URL(r.body['fijo/mio/1.jpg']).searchParams
  expect(p.get('X-Amz-Date')).toBe('20261224T120000Z'); expect(p.get('X-Amz-Expires')).toBe(String(36 * 3600))
})
test('limpiar: borra lo que sobra y olvida solo lo que se borró de verdad', async () => {
  const s = setup()
  expect((await s.ask({ do: 'limpiar' })).body).toEqual({ borrados: 1 })
  expect(s.web).toHaveBeenCalledTimes(2)
  expect(s.admin).toHaveBeenLastCalledWith('forget_chat_files', { paths: ['fijo/x.jpg'] })
})
test('limpiar: sigue mientras quede, pero sin dar vueltas a lo que no se deja borrar', async () => {
  const many = Array.from({ length: 120 }, (_, i) => `fijo/${i}.jpg`)
  let left = many
  const admin: Deps['admin'] = async (name, args) => {
    if (name === 'chat_files_to_clean') return { data: left.slice(0, 50), error: null }
    left = left.filter((p) => !(args!.paths as string[]).includes(p)); return { data: null, error: null }
  }
  expect((await setup({ admin }).ask({ do: 'limpiar' })).body).toEqual({ borrados: 120 })
  left = many
  const s = setup({ admin, fetch: vi.fn(async () => new Response(null, { status: 500 })) as typeof fetch })
  expect((await s.ask({ do: 'limpiar' })).body).toEqual({ borrados: 0 })
})
test('ver también limpia de paso', async () => {
  const s = setup(); await s.ask({ do: 'ver', paths: ['fijo/mio/1.jpg'] }); await Promise.all(s.waiting)
  expect(s.admin).toHaveBeenLastCalledWith('forget_chat_files', { paths: ['fijo/x.jpg'] })
})
test('con el tope lleno, limpia y lo intenta otra vez: lo que se acaba de eliminar deja sitio', async () => {
  let full = true
  const user = vi.fn<Deps['user']>(async () => full ? { data: null, error: { code: 'P0001', message: 'Has llegado a tu tope de 1 GB.' } } : { data: [{ n: 0, kind: 'video', path: 'v60/a/b/m/0.mp4' }], error: null })
  const admin: Deps['admin'] = async (name) => { if (name === 'forget_chat_files') full = false; return { data: name === 'chat_files_to_clean' ? ['fijo/x.jpg'] : null, error: null } }
  expect((await setup({ user, admin }).ask({ do: 'subir', files: [video] })).status).toBe(200)
  expect(user).toHaveBeenCalledTimes(2)
})
test('un tropiezo de la base no se da como un no: se puede volver a intentar', async () => {
  for (const code of ['', 'PGRST002', '57014']) {
    const s = setup({ user: async () => ({ data: null, error: { code, message: 'TypeError: fetch failed' } }) })
    expect(await s.ask({ do: 'subir', files: [video] })).toEqual({ status: 500, body: { message: 'No se pudo preparar el archivo' } })
  }
})
test('cada subida limpia de paso, sin hacer esperar', async () => {
  const s = setup(); await s.ask({ do: 'subir', files: [video] }); await Promise.all(s.waiting)
  expect(s.admin).toHaveBeenLastCalledWith('forget_chat_files', { paths: ['fijo/x.jpg'] })
})
test.each([[null], [{}], [{ do: 'otra' }], [{ do: 'ver' }], [{ do: 'ver', paths: Array(201).fill('x') }], [{ do: 'subir', files: 'x' }]])('no entiende %j', async (body) => {
  expect((await setup().ask(body)).status).toBe(400)
})
test('sin las llaves puestas lo dice, sin romperse', async () => {
  expect(await setup({ r2: { url: '', keyId: '', secret: '' } }).ask({ do: 'subir', files: [video] })).toEqual({ status: 503, body: { message: 'Las fotos y los vídeos aún no están activados' } })
})
