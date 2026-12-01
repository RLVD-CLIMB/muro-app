export {}

const m = vi.hoisted(() => {
  const result = { data: [] as unknown[], error: null as null | { message: string } }
  const order2 = vi.fn(async (_c: string, _o: unknown) => result)
  const order = vi.fn((_c: string, _o: unknown) => ({ order: order2 }))
  const not = vi.fn((_c: string, _op: string, _v: unknown) => ({ order }))
  const maybeSingle = vi.fn()
  const select = vi.fn((_cols: string) => ({ not, eq: () => ({ maybeSingle }) }))
  const from = vi.fn((_table: string) => ({ select }))
  return { result, order, order2, not, select, from, maybeSingle }
})
vi.mock('./supabase.ts', () => ({ supabase: { from: m.from } }))

const { listPublishedWalls, loadVersion } = await import('./wallsApi.ts')

beforeEach(() => {
  vi.clearAllMocks()
  m.result.data = []
  m.result.error = null
})

test('lista las paredes publicadas, la activa primero y luego la más nueva', async () => {
  m.result.data = [{ id: 'a', name: 'Actual', is_active: true }]
  expect(await listPublishedWalls()).toEqual(m.result.data)
  expect(m.from).toHaveBeenCalledWith('wall_versions')
  expect(m.not).toHaveBeenCalledWith('published_at', 'is', null)
  expect(m.order).toHaveBeenCalledWith('is_active', { ascending: false })
  expect(m.order2).toHaveBeenCalledWith('published_at', { ascending: false })
})

test('si la base falla al listar paredes, lo lanza', async () => {
  m.result.error = { message: 'x' }
  await expect(listPublishedWalls()).rejects.toBeTruthy()
})

test('un id de pared mal formado cuenta como pared que no existe', async () => {
  m.maybeSingle.mockResolvedValue({ data: null, error: { code: '22P02', message: 'invalid input syntax for type uuid' } })
  expect(await loadVersion('abc')).toBeNull()
})

test('otros errores al cargar la pared se lanzan', async () => {
  m.maybeSingle.mockResolvedValue({ data: null, error: { code: '500', message: 'x' } })
  await expect(loadVersion('abc')).rejects.toBeTruthy()
})
