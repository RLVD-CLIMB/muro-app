export {}

const mock = vi.hoisted(() => {
  const calls: unknown[][] = []
  const result = { del: { error: null as null | { code?: string; message: string } }, upsertErrors: [] as unknown[], uses: { data: [] as { problem_id: string; hold_id: string }[] | null, error: null as unknown } }
  const from = vi.fn((table: string) => ({
    delete: () => ({ in: (c: string, v: string[]) => { calls.push(['delete', table, c, v]); return Promise.resolve(result.del) } }),
    upsert: (rows: unknown, opts: unknown) => { calls.push(['upsert', table, rows, opts]); return Promise.resolve({ error: result.upsertErrors.shift() ?? null }) },
    select: () => ({ in: () => Promise.resolve(result.uses) }),
  }))
  return { calls, result, client: { from } }
})
vi.mock('./supabase.ts', () => ({ supabase: mock.client }))

const { saveHolds, HoldInUseError } = await import('./adminApi.ts')

const hold = (id: string) => ({ id, panelId: 'p1', kind: 'hold' as const, shape: { type: 'ellipse' as const, cx: 1, cy: 2, rx: 3, ry: 4, rot: 0 } })

beforeEach(() => {
  mock.calls.length = 0
  mock.result.del = { error: null }
  mock.result.upsertErrors = []
  mock.result.uses = { data: [{ problem_id: 'a', hold_id: 'd1' }, { problem_id: 'b', hold_id: 'd1' }], error: null }
})

describe('saveHolds', () => {
  test('borra, da de alta en bloque y actualiza', async () => {
    await saveHolds({ created: [hold('n1'), hold('n2')], updated: [{ ...hold('u1'), kind: 'volume' }], deleted: ['d1'] })
    expect(mock.calls[0]).toEqual(['delete', 'holds', 'id', ['d1']])
    expect(mock.calls[1]).toEqual(['upsert', 'holds', [
      { id: 'n1', panel_id: 'p1', kind: 'hold', shape: hold('n1').shape },
      { id: 'n2', panel_id: 'p1', kind: 'hold', shape: hold('n2').shape },
    ], { onConflict: 'id' }])
    expect(mock.calls[2]).toEqual(['upsert', 'holds', [
      { id: 'u1', panel_id: 'p1', kind: 'volume', shape: hold('u1').shape },
    ], { onConflict: 'id' }])
  })

  test('muchos cambios van en una sola petición', async () => {
    await saveHolds({ created: [], updated: Array.from({ length: 220 }, (_, i) => hold(`u${i}`)), deleted: [] })
    expect(mock.calls).toHaveLength(1)
    expect(mock.calls[0]![2]).toHaveLength(220)
  })

  test('reintentar tras un guardado a medias repite las altas sin chocar con el id', async () => {
    const changes = { created: [hold('n1')], updated: [hold('u1')], deleted: [] }
    mock.result.upsertErrors.push(null, { message: 'red' })
    await expect(saveHolds(changes)).rejects.toThrow('No se pudieron guardar los cambios')
    await saveHolds(changes)
    expect(mock.calls.filter((c) => c[0] === 'upsert')).toHaveLength(4)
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

  test('cuenta bloques distintos, no presas usadas', async () => {
    mock.result.del = { error: { code: '23503', message: 'fk' } }
    mock.result.uses = { data: [{ problem_id: 'a', hold_id: 'd1' }, { problem_id: 'a', hold_id: 'd2' }], error: null }
    const changes = { created: [], updated: [], deleted: ['d1', 'd2', 'd3'] }
    await expect(saveHolds(changes)).rejects.toThrow('se usa en 1 bloque;')
    // Dice cuáles, para que el editor las devuelva y se pueda guardar lo demás
    await expect(saveHolds(changes)).rejects.toMatchObject({ holdIds: ['d1', 'd2'] })
  })

  test.each([
    ['no se ve ningún bloque', { data: [], error: null }],
    ['el recuento falla', { data: null, error: { message: 'x' } }],
  ])('si %s, no dice «0 bloques»', async (_caso, uses) => {
    mock.result.del = { error: { code: '23503', message: 'fk' } }
    mock.result.uses = uses
    await expect(saveHolds({ created: [], updated: [], deleted: ['d1'] })).rejects.toThrow(
      'Una de las presas que quieres borrar se usa en algún bloque (puede ser un borrador de otra persona); no se puede borrar')
  })
})
