export {}

const mock = vi.hoisted(() => {
  const insert = vi.fn()
  const result = vi.fn()
  // .order('climbed_on').order('created_at').order('id').range()
  const range = vi.fn((_from: number, _to: number) => result())
  const order2 = vi.fn((_c: string, _o: unknown) => ({ order: () => ({ range }) }))
  const order1 = vi.fn((_c: string, _o: unknown) => ({ order: order2 }))
  const eq = vi.fn(() => ({ order: order1 }))
  const select = vi.fn(() => ({ eq }))
  const deleteSelect = vi.fn()
  const deleteEq = vi.fn((_c: string, _v: string) => ({ select: () => deleteSelect() }))
  const from = vi.fn(() => ({ insert, select, delete: () => ({ eq: deleteEq }) }))
  return { insert, select, eq, order1, order2, result, deleteSelect, deleteEq, from }
})
vi.mock('./supabase.ts', () => ({ supabase: { from: mock.from } }))

const { logAscent, deleteAscent, listAscents, listMyAscents } = await import('./ascents.ts')

beforeEach(() => vi.clearAllMocks())
afterEach(() => vi.useRealTimers())

describe('logAscent', () => {
  test('inserta la ascensión; sin fecha, la de hoy en el móvil (no la de UTC)', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 0, 5, 0, 30))
    mock.insert.mockResolvedValue({ error: null })
    await logAscent({ problemId: 'p1', stars: 4, grade: 10, attempts: 1 })
    expect(mock.from).toHaveBeenCalledWith('ascents')
    expect(mock.insert).toHaveBeenCalledWith({ id: expect.any(String), problem_id: 'p1', stars: 4, grade: 10, attempts: 1, climbed_on: '2026-01-05', note: '' })
  })

  test('respeta la fecha y la nota que le den', async () => {
    mock.insert.mockResolvedValue({ error: null })
    await logAscent({ problemId: 'p1', stars: 1, grade: 0, attempts: 10, climbedOn: '2025-12-31', note: ' duro ' })
    expect(mock.insert).toHaveBeenCalledWith({ id: expect.any(String), problem_id: 'p1', stars: 1, grade: 0, attempts: 10, climbed_on: '2025-12-31', note: 'duro' })
  })

  test('los motivos conocidos de la base se muestran; los demás, no', async () => {
    mock.insert.mockResolvedValueOnce({ error: { message: 'La versión está archivada y es de solo lectura' } })
    await expect(logAscent({ problemId: 'p1', stars: 4, grade: 10, attempts: 2 })).rejects.toThrow('La versión está archivada y es de solo lectura')
    mock.insert.mockResolvedValueOnce({ error: { message: 'connection reset' } })
    await expect(logAscent({ problemId: 'p1', stars: 4, grade: 10, attempts: 2 })).rejects.toThrow('No se pudo apuntar la ascensión')
  })
})

describe('deleteAscent', () => {
  test('borra la ascensión por su id', async () => {
    mock.deleteSelect.mockResolvedValue({ data: [{ id: 'a1' }], error: null })
    await deleteAscent('a1')
    expect(mock.deleteEq).toHaveBeenCalledWith('id', 'a1')
  })

  test('si no borra ninguna fila o da error, avisa', async () => {
    mock.deleteSelect.mockResolvedValueOnce({ data: [], error: null })
    await expect(deleteAscent('a1')).rejects.toThrow('No se pudo borrar la ascensión')
    mock.deleteSelect.mockResolvedValueOnce({ data: null, error: { message: 'x' } })
    await expect(deleteAscent('a1')).rejects.toThrow('No se pudo borrar la ascensión')
  })
})

describe('listAscents', () => {
  test('las más recientes primero, con el nombre de quien la hizo', async () => {
    mock.result.mockResolvedValue({
      data: [{ id: 'a1', user_id: 'u1', climbed_on: '2026-11-30', created_at: 'c', stars: 4, grade: 10, attempts: 1, profiles: { display_name: 'Ana', hide_ranking: false } }],
      error: null,
    })
    const rows = await listAscents('p1')
    expect(mock.select).toHaveBeenCalledWith('id, user_id, climbed_on, created_at, stars, grade, attempts, profiles!ascents_user_id_fkey(display_name, hide_ranking)')
    expect(mock.eq).toHaveBeenCalledWith('problem_id', 'p1')
    expect(mock.order1).toHaveBeenCalledWith('climbed_on', { ascending: false })
    expect(mock.order2).toHaveBeenCalledWith('created_at', { ascending: false })
    expect(rows).toEqual([{ id: 'a1', userId: 'u1', name: 'Ana', hidden: false, createdAt: 'c', climbedOn: '2026-11-30', stars: 4, grade: 10, attempts: 1 }])
  })

  test('si la base da error, lo lanza', async () => {
    mock.result.mockResolvedValue({ data: null, error: { message: 'x' } })
    await expect(listAscents('p1')).rejects.toBeDefined()
  })
})

describe('listMyAscents', () => {
  test('mis ascensiones, las más recientes primero, con el nombre del bloque', async () => {
    mock.result.mockResolvedValue({
      data: [{ id: 'a1', problem_id: 'p1', climbed_on: '2026-11-30', stars: 4, grade: 10, attempts: null, problems: { name: 'Travesía', setter_grade: 8, consensus_grade: null } }],
      error: null,
    })
    const rows = await listMyAscents('u1')
    expect(mock.select).toHaveBeenCalledWith('id, problem_id, climbed_on, stars, grade, attempts, problems!ascents_problem_id_fkey(name, setter_grade, consensus_grade)')
    expect(mock.eq).toHaveBeenCalledWith('user_id', 'u1')
    expect(mock.order1).toHaveBeenCalledWith('climbed_on', { ascending: false })
    expect(mock.order2).toHaveBeenCalledWith('created_at', { ascending: false })
    expect(rows).toEqual([{ id: 'a1', problemId: 'p1', problemName: 'Travesía', climbedOn: '2026-11-30', stars: 4, grade: 10, problemGrade: 8, attempts: null }])
  })

  test('si la base da error, lo lanza', async () => {
    mock.result.mockResolvedValue({ data: null, error: { message: 'x' } })
    await expect(listMyAscents('u1')).rejects.toBeDefined()
  })
})
