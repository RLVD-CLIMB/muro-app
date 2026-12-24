const m = vi.hoisted(() => ({
  upload: vi.fn(), remove: vi.fn(async () => ({ data: [], error: null })), list: vi.fn(async () => ({ data: [] as { name: string }[], error: null })), rpc: vi.fn(),
  tables: {} as Record<string, { data: unknown[] | null; error: { message: string } | null }>,
}))
vi.mock('./supabase.ts', () => {
  const from = (table: string) => {
    const answer = Promise.resolve(m.tables[table] ?? { data: [], error: null })
    const query: Record<string, unknown> = { then: answer.then.bind(answer) }
    for (const k of ['select', 'eq', 'in', 'order', 'not']) query[k] = () => query
    return query
  }
  return { supabase: { from, rpc: m.rpc, storage: { from: (b: string) => { expect(b).toBe('site-requests'); return m } } } }
})
const { sendSiteRequest, clearRequestPhotos, listMyRequests, requestStates, asksManager, setAsksManager } = await import('./siteRequests.ts')

const blob = (t: string) => new Blob([t], { type: 'image/jpeg' })
const draft = () => ({ id: 'r1', userId: 'u1', name: ' Roco ', kind: 'rocodromo' as const, lat: 1, lng: 2, runsIt: false, thumb: 'data:image/jpeg;base64,AA', photos: [{ id: 'a', blob: blob('a') }, { id: 'b', blob: blob('b') }] })

beforeEach(() => { vi.clearAllMocks(); m.tables = {}; m.upload.mockResolvedValue({ error: null }); m.rpc.mockResolvedValue({ data: 's1', error: null }) })

test('primero sube las fotos y después crea la solicitud, en su orden', async () => {
  await sendSiteRequest(draft())
  expect(m.upload.mock.calls.map((c) => c[0])).toEqual(['u1/r1/a.jpg', 'u1/r1/b.jpg'])
  expect(m.rpc).toHaveBeenCalledWith('request_site', { id: 'r1', name: 'Roco', kind: 'rocodromo', lat: 1, lng: 2, photos: ['u1/r1/a.jpg', 'u1/r1/b.jpg'], runs_it: false, thumb: 'data:image/jpeg;base64,AA' })
})

test('si falla una foto dice cuál y no crea nada; al repetir, la que ya estaba subida no estorba', async () => {
  m.upload.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: { message: 'red' } })
  await expect(sendSiteRequest(draft())).rejects.toThrow('No se pudo subir la foto 2. Vuelve a intentarlo')
  expect(m.rpc).not.toHaveBeenCalled()
  m.upload.mockResolvedValueOnce({ error: { message: 'The resource already exists', statusCode: '409' } })
  await sendSiteRequest(draft())
  expect(m.rpc).toHaveBeenCalledTimes(1)
})

test('limpia las fotos de envíos que no llegaron a salir, y no toca las de las demás solicitudes', async () => {
  m.tables.site_requests = { data: [{ id: 'otra' }], error: null }
  m.list.mockResolvedValueOnce({ data: [{ name: 'viejo' }, { name: 'otra' }, { name: 'r1' }], error: null }).mockResolvedValueOnce({ data: [{ name: 'x.jpg' }], error: null })
  await sendSiteRequest(draft())
  expect(m.remove).toHaveBeenCalledTimes(1)
  expect(m.remove).toHaveBeenCalledWith(['u1/viejo/x.jpg'])
})

test('si no sabe qué solicitudes hay, no borra ninguna foto', async () => {
  m.tables.site_requests = { data: null, error: { message: 'red' } }
  m.list.mockResolvedValue({ data: [{ name: 'otra' }], error: null })
  await sendSiteRequest(draft())
  expect(m.remove).not.toHaveBeenCalled()
  expect(m.rpc).toHaveBeenCalled()
  m.list.mockResolvedValue({ data: [], error: null })
})

test('mis solicitudes: cuál espera foto y cuál está ya en la app', async () => {
  const row = (id: string, state: string, over: object = {}) => ({ id, site_id: `s-${id}`, user_id: 'u1', name: id, kind: 'rocodromo', state, note: null, created_at: '2026-12-23', decided_at: null, runs_it: false, thumb: null, ...over })
  m.tables.site_requests = { data: [row('a', 'cambios'), row('b', 'aprobado'), row('c', 'aprobado'), row('d', 'aprobado', { site_id: null })], error: null }
  m.tables.site_request_photos = { data: [{ request_id: 'a', position: 3 }], error: null }
  // La base solo enseña los sitios aprobados con pared
  m.tables.sites = { data: [{ id: 's-b' }], error: null }
  const list = await listMyRequests('u1')
  expect(list.map((r) => [r.id, r.bad, r.inApp])).toEqual([['a', [3], false], ['b', [], true], ['c', [], false], ['d', [], false]])
  m.tables.site_requests = { data: null, error: { message: 'red' } }
  await expect(listMyRequests('u1')).rejects.toThrow('No se pudieron cargar tus solicitudes')
})

test('para la fila del Perfil basta con el estado de cada una', async () => {
  m.tables.site_requests = { data: [{ id: 'a', site_id: 's', state: 'cambios' }], error: null }
  expect(await requestStates('u1')).toEqual([{ id: 'a', siteId: 's', state: 'cambios' }])
})

test('la pregunta: si no se puede leer o guardar, avisa', async () => {
  m.rpc.mockResolvedValueOnce({ data: true, error: null })
  expect(await asksManager()).toBe(true)
  m.rpc.mockResolvedValueOnce({ data: null, error: { code: 'PGRST202', message: 'no existe' } })
  await expect(asksManager()).rejects.toThrow('No se pudo comprobar')
  await setAsksManager(true)
  expect(m.rpc).toHaveBeenLastCalledWith('set_ask_site_manager', { value: true })
  m.rpc.mockResolvedValueOnce({ data: null, error: { message: 'x' } })
  await expect(setAsksManager(false)).rejects.toThrow('No se pudo guardar')
})

test('los avisos de la base llegan tal cual; los técnicos, no', async () => {
  m.rpc.mockResolvedValueOnce({ data: null, error: { code: 'P0001', message: 'Has pedido 20 rocódromos en un día. Sigue mañana' } })
  await expect(sendSiteRequest(draft())).rejects.toThrow('Has pedido 20 rocódromos en un día. Sigue mañana')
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
