export {}

const m = vi.hoisted(() => {
  const result = { data: [] as unknown[], error: null as null | { message: string } }
  const eq = vi.fn(async (_c: string, _v: unknown) => result)
  const not = vi.fn((_c: string, _op: string, _v: unknown) => ({ eq }))
  const maybeSingle = vi.fn()
  const select = vi.fn((_cols: string) => ({ not, eq: () => ({ maybeSingle }) }))
  const from = vi.fn((_table: string) => ({ select }))
  return { result, eq, not, select, from, maybeSingle }
})
vi.mock('./supabase.ts', () => ({ supabase: { from: m.from } }))

const { listArchivedWalls, loadVersion } = await import('./wallsApi.ts')

const row = (id: string, publishedAt: string, problems: { created_at: string; is_draft: boolean }[] = [], panels: unknown[] = []) =>
  ({ id, name: `Muro ${id}`, published_at: publishedAt, panels, problems })
const published = (at: string) => ({ created_at: at, is_draft: false })

beforeEach(() => {
  vi.clearAllMocks()
  m.result.data = []
  m.result.error = null
})

test('pide solo las publicadas que no están activas', async () => {
  await listArchivedWalls()
  expect(m.from).toHaveBeenCalledWith('wall_versions')
  expect(m.not).toHaveBeenCalledWith('published_at', 'is', null)
  expect(m.eq).toHaveBeenCalledWith('is_active', false)
})

test('ordena por el último bloque o, si no hay, por la publicación; lo nuevo primero', async () => {
  m.result.data = [
    row('vieja', '2026-01-01T00:00:00Z'),
    row('con-bloques', '2025-01-01T00:00:00Z', [published('2026-05-01T00:00:00Z'), published('2026-03-01T00:00:00Z')]),
    row('nueva', '2026-04-01T00:00:00Z'),
  ]
  expect((await listArchivedWalls()).map((w) => w.id)).toEqual(['con-bloques', 'nueva', 'vieja'])
})

test('cuenta solo los publicados y toma de portada el primer panel', async () => {
  m.result.data = [row('a', '2026-01-01T00:00:00Z',
    [published('2026-02-01T00:00:00Z'), { created_at: '2026-09-01T00:00:00Z', is_draft: true }],
    [{ id: 'p2', position: 2 }, { id: 'p1', position: 1 }])]
  expect(await listArchivedWalls()).toEqual([{
    id: 'a', name: 'Muro a', publishedAt: '2026-01-01T00:00:00Z', coverPanel: { id: 'p1', position: 1 },
    problemCount: 1, lastProblemAt: '2026-02-01T00:00:00Z',
  }])
})

test('sin paneles ni bloques', async () => {
  m.result.data = [row('a', '2026-01-01T00:00:00Z')]
  expect((await listArchivedWalls())[0]).toMatchObject({ coverPanel: null, problemCount: 0, lastProblemAt: null })
})

test('si la consulta falla, lanza', async () => {
  m.result.error = { message: 'x' }
  await expect(listArchivedWalls()).rejects.toBeTruthy()
})

test('un id de pared mal formado cuenta como pared que no existe', async () => {
  m.maybeSingle.mockResolvedValue({ data: null, error: { code: '22P02', message: 'invalid input syntax for type uuid' } })
  expect(await loadVersion('abc')).toBeNull()
})

test('otros errores al cargar la pared se lanzan', async () => {
  m.maybeSingle.mockResolvedValue({ data: null, error: { code: '500', message: 'x' } })
  await expect(loadVersion('abc')).rejects.toBeTruthy()
})
