const m = vi.hoisted(() => ({ rpc: vi.fn(async () => ({ error: null })), clear: vi.fn(async () => true) }))
vi.mock('./supabase.ts', () => {
  const query = { select: () => query, eq: () => query, order: () => query, range: async () => ({ data: [], error: null }) }
  return { supabase: { from: () => query, rpc: m.rpc } }
})
vi.mock('./siteRequests.ts', () => ({ clearRequestPhotos: m.clear }))
const { deleteMyAccount } = await import('./profiles.ts')

test('borrar la cuenta quita también las fotos del rocódromo que pidió; si no puede, no borra nada', async () => {
  m.clear.mockResolvedValueOnce(false)
  await expect(deleteMyAccount('u1')).rejects.toThrow('No se pudo borrar la cuenta')
  expect(m.rpc).not.toHaveBeenCalled()
  await deleteMyAccount('u1')
  expect(m.clear).toHaveBeenLastCalledWith('u1')
  expect(m.rpc).toHaveBeenCalledWith('delete_my_account')
})

export {}
