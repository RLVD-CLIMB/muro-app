const m = vi.hoisted(() => ({
  upload: vi.fn(), remove: vi.fn(async () => ({ data: [], error: null })), list: vi.fn(async () => ({ data: [] as { name: string }[], error: null })), rpc: vi.fn(),
}))
vi.mock('./supabase.ts', () => ({ supabase: { rpc: m.rpc, storage: { from: (b: string) => { expect(b).toBe('site-requests'); return m } } } }))
const { sendSiteRequest, clearRequestPhotos } = await import('./siteRequests.ts')

const blob = (t: string) => new Blob([t], { type: 'image/jpeg' })
const draft = () => ({ id: 'r1', userId: 'u1', name: ' Roco ', kind: 'rocodromo' as const, lat: 1, lng: 2, photos: [{ id: 'a', blob: blob('a') }, { id: 'b', blob: blob('b') }] })

beforeEach(() => { vi.clearAllMocks(); m.upload.mockResolvedValue({ error: null }); m.rpc.mockResolvedValue({ data: 's1', error: null }) })

test('primero sube las fotos y después crea la solicitud, en su orden', async () => {
  await sendSiteRequest(draft())
  expect(m.upload.mock.calls.map((c) => c[0])).toEqual(['u1/r1/a.jpg', 'u1/r1/b.jpg'])
  expect(m.rpc).toHaveBeenCalledWith('request_site', { id: 'r1', name: 'Roco', kind: 'rocodromo', lat: 1, lng: 2, photos: ['u1/r1/a.jpg', 'u1/r1/b.jpg'] })
})

test('si falla una foto dice cuál y no crea nada; al repetir, la que ya estaba subida no estorba', async () => {
  m.upload.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: { message: 'red' } })
  await expect(sendSiteRequest(draft())).rejects.toThrow('No se pudo subir la foto 2. Vuelve a intentarlo')
  expect(m.rpc).not.toHaveBeenCalled()
  m.upload.mockResolvedValueOnce({ error: { message: 'The resource already exists', statusCode: '409' } })
  await sendSiteRequest(draft())
  expect(m.rpc).toHaveBeenCalledTimes(1)
})

test('limpia las fotos de envíos que no llegaron a salir', async () => {
  m.list.mockResolvedValueOnce({ data: [{ name: 'viejo' }, { name: 'r1' }], error: null }).mockResolvedValueOnce({ data: [{ name: 'x.jpg' }], error: null })
  await sendSiteRequest(draft())
  expect(m.remove).toHaveBeenCalledWith(['u1/viejo/x.jpg'])
})

test('los avisos de la base llegan tal cual; los técnicos, no', async () => {
  m.rpc.mockResolvedValueOnce({ data: null, error: { code: 'P0001', message: 'Ya tienes una solicitud en marcha' } })
  await expect(sendSiteRequest(draft())).rejects.toThrow('Ya tienes una solicitud en marcha')
  m.rpc.mockResolvedValueOnce({ data: null, error: { code: '23514', message: 'violates check constraint' } })
  await expect(sendSiteRequest(draft())).rejects.toThrow('No se pudo enviar. Vuelve a intentarlo')
})

test('al borrar la cuenta se quitan todas las fotos, y avisa si alguna no se deja', async () => {
  const stored = () => m.list.mockResolvedValueOnce({ data: [{ name: 'r1' }], error: null }).mockResolvedValueOnce({ data: [{ name: 'x.jpg' }, { name: 'y.jpg' }], error: null })
  stored()
  expect(await clearRequestPhotos('u1')).toBe(true)
  expect(m.remove).toHaveBeenCalledWith(['u1/r1/x.jpg', 'u1/r1/y.jpg'])
  stored()
  m.remove.mockResolvedValueOnce({ data: [], error: { message: 'red' } } as never)
  expect(await clearRequestPhotos('u1')).toBe(false)
})

export {}
