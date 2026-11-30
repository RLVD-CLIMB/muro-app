export {}

const mock = vi.hoisted(() => {
  const calls: unknown[][] = []
  const result = { del: { error: null as null | { code?: string; message: string } }, ins: { error: null as unknown }, upd: { error: null as unknown }, count: 2 }
  const from = vi.fn((table: string) => ({
    delete: () => ({ in: (c: string, v: string[]) => { calls.push(['delete', table, c, v]); return Promise.resolve(result.del) } }),
    upsert: (rows: unknown, opts: unknown) => { calls.push(['upsert', table, rows, opts]); return Promise.resolve(result.ins) },
    update: (row: unknown) => ({ eq: (c: string, v: string) => { calls.push(['update', table, row, c, v]); return Promise.resolve(result.upd) } }),
    select: () => ({ in: () => Promise.resolve({ count: result.count, error: null }) }),
  }))
  return { calls, result, client: { from } }
})
vi.mock('./supabase.ts', () => ({ supabase: mock.client }))

const { saveHolds, HoldInUseError } = await import('./adminApi.ts')

const hold = (id: string) => ({ id, panelId: 'p1', kind: 'hold' as const, shape: { type: 'ellipse' as const, cx: 1, cy: 2, rx: 3, ry: 4, rot: 0 } })

beforeEach(() => {
  mock.calls.length = 0
  mock.result.del = { error: null }
  mock.result.ins = { error: null }
  mock.result.upd = { error: null }
})

describe('saveHolds', () => {
  test('borra, da de alta en bloque y actualiza', async () => {
    await saveHolds({ created: [hold('n1'), hold('n2')], updated: [{ ...hold('u1'), kind: 'volume' }], deleted: ['d1'] })
    expect(mock.calls[0]).toEqual(['delete', 'holds', 'id', ['d1']])
    expect(mock.calls[1]).toEqual(['upsert', 'holds', [
      { id: 'n1', panel_id: 'p1', kind: 'hold', shape: hold('n1').shape },
      { id: 'n2', panel_id: 'p1', kind: 'hold', shape: hold('n2').shape },
    ], { onConflict: 'id' }])
    expect(mock.calls[2]).toEqual(['update', 'holds', { kind: 'volume', shape: hold('u1').shape }, 'id', 'u1'])
  })

  test('reintentar tras un guardado a medias repite las altas sin chocar con el id', async () => {
    mock.result.upd = { error: { message: 'red' } }
    const changes = { created: [hold('n1')], updated: [hold('u1')], deleted: [] }
    await expect(saveHolds(changes)).rejects.toThrow('No se pudieron guardar los cambios')
    mock.result.upd = { error: null }
    await saveHolds(changes)
    expect(mock.calls.filter((c) => c[0] === 'upsert')).toHaveLength(2)
  })

  test('sin cambios no hace nada', async () => {
    await saveHolds({ created: [], updated: [], deleted: [] })
    expect(mock.calls).toHaveLength(0)
  })

  test('si una presa está en bloques, avisa cuántos y no sigue', async () => {
    mock.result.del = { error: { code: '23503', message: 'fk' } }
    const p = saveHolds({ created: [hold('n1')], updated: [], deleted: ['d1'] })
    await expect(p).rejects.toBeInstanceOf(HoldInUseError)
    await expect(saveHolds({ created: [], updated: [], deleted: ['d1'] })).rejects.toThrow('se usa en 2 bloques')
    expect(mock.calls.some((c) => c[0] === 'upsert')).toBe(false)
  })
})
