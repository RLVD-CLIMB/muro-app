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
const photos = vi.hoisted(() => ({ clearRequestPhotos: vi.fn(async () => true) }))
vi.mock('./siteRequests.ts', () => photos)
const chat = vi.hoisted(() => ({ cleanChatMedia: vi.fn(async () => {}) }))
vi.mock('./chatMedia.ts', () => chat)

const { listMembers, deleteUser, createGenericUser, setAdmin, setTrainingRoles } = await import('./members.ts')

test('los miembros salen por nombre, con su tipo y cuántos bloques han publicado', async () => {
  mock.tables.profiles = [
    { id: 'z', display_name: 'Zoe', is_admin: false, is_generic: true, is_owner: false, created_at: '2026-02-01T00:00:00Z' },
    { id: 'a', display_name: 'Ana', is_admin: true, is_generic: false, is_owner: true, is_coach: true, created_at: '2026-01-01T00:00:00Z' },
  ]
  mock.tables.problems = [{ setter_id: 'z' }, { setter_id: 'z' }]
  expect(await listMembers()).toEqual([
    { id: 'a', name: 'Ana', isAdmin: true, isGeneric: false, isOwner: true, joinedAt: '2026-01-01T00:00:00Z', firstName: null, lastName: null, nickname: null, problems: 0, isCoach: true, isSelfCoached: false },
    { id: 'z', name: 'Zoe', isAdmin: false, isGeneric: true, isOwner: false, joinedAt: '2026-02-01T00:00:00Z', firstName: null, lastName: null, nickname: null, problems: 2, isCoach: false, isSelfCoached: false },
  ])
})

test('eliminar, crear genéricos y dar permisos usan sus funciones', async () => {
  mock.rpc.mockResolvedValue({ error: null })
  await deleteUser('z', 'g')
  expect(mock.rpc).toHaveBeenCalledWith('delete_user', { u: 'z', heir: 'g' })
  expect(photos.clearRequestPhotos).toHaveBeenCalledWith('z')
  expect(chat.cleanChatMedia).toHaveBeenCalled() // las fotos y los vídeos que mandó en el chat
  await deleteUser('z', null)
  expect(mock.rpc).toHaveBeenCalledWith('delete_user', { u: 'z' })
  await createGenericUser(' Antiguos ')
  expect(mock.rpc).toHaveBeenCalledWith('create_generic_user', { name: 'Antiguos' })
  await setAdmin('z', true)
  expect(mock.rpc).toHaveBeenCalledWith('set_admin', { u: 'z', value: true })
  await setTrainingRoles('z', true, false)
  expect(mock.rpc).toHaveBeenCalledWith('set_training_roles', { u: 'z', coach: true, self_coached: false })
})

test('solo se enseñan los motivos conocidos', async () => {
  mock.rpc.mockResolvedValue({ error: { message: 'Elige el usuario genérico que se queda sus bloques' } })
  await expect(deleteUser('z', null)).rejects.toThrow('Elige el usuario genérico que se queda sus bloques')
  mock.rpc.mockResolvedValue({ error: { message: 'detalle interno' } })
  await expect(deleteUser('z', null)).rejects.toThrow('No se pudo eliminar el usuario')
  await expect(createGenericUser('x')).rejects.toThrow('No se pudo crear el usuario')
  await expect(setAdmin('z', true)).rejects.toThrow('No se pudo cambiar el permiso')
})
