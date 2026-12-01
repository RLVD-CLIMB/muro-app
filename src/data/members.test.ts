export {}

const mock = vi.hoisted(() => {
  const tables: Record<string, unknown[]> = {}
  const from = vi.fn((table: string) => {
    const query = {
      select: () => query, eq: () => query, order: () => query,
      range: async () => ({ data: tables[table], error: null }),
    }
    return query
  })
  return { tables, from, rpc: vi.fn() }
})
vi.mock('./supabase.ts', () => ({ supabase: { from: mock.from, rpc: mock.rpc } }))

const { listMembers, deleteUser } = await import('./members.ts')

test('los miembros salen por nombre, con cuántos bloques han publicado', async () => {
  mock.tables.profiles = [
    { id: 'z', display_name: 'Zoe', is_admin: false, created_at: '2026-02-01T00:00:00Z' },
    { id: 'a', display_name: 'Ana', is_admin: true, created_at: '2026-01-01T00:00:00Z' },
  ]
  mock.tables.problems = [{ setter_id: 'z' }, { setter_id: 'z' }]
  expect(await listMembers()).toEqual([
    { id: 'a', name: 'Ana', isAdmin: true, joinedAt: '2026-01-01T00:00:00Z', problems: 0 },
    { id: 'z', name: 'Zoe', isAdmin: false, joinedAt: '2026-02-01T00:00:00Z', problems: 2 },
  ])
})

test('eliminar usa delete_user y enseña solo los motivos conocidos', async () => {
  mock.rpc.mockResolvedValue({ error: null })
  await deleteUser('z')
  expect(mock.rpc).toHaveBeenCalledWith('delete_user', { u: 'z' })
  mock.rpc.mockResolvedValue({ error: { message: 'Ese usuario no existe' } })
  await expect(deleteUser('z')).rejects.toThrow('Ese usuario no existe')
  mock.rpc.mockResolvedValue({ error: { message: 'detalle interno' } })
  await expect(deleteUser('z')).rejects.toThrow('No se pudo eliminar el usuario')
})
