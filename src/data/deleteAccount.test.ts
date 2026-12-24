const m = vi.hoisted(() => ({ rpc: vi.fn(async () => ({ error: null })), clear: vi.fn(async () => true), old: vi.fn(async (_p: string[]) => ({ error: null })), clean: vi.fn(async (_p: string[]) => {}), sent: [] as unknown[] }))
vi.mock('./supabase.ts', () => {
  const from = (table: string) => { const query = { select: () => query, eq: () => query, order: () => query, range: async () => ({ data: table === 'messages' ? m.sent : [], error: null }) }; return query }
  return { supabase: { from, rpc: m.rpc, storage: { from: () => ({ remove: m.old }) } } }
})
vi.mock('./chatMedia.ts', async () => ({ inR2: (p: string) => /^(v60|fijo)\//.test(p), removeChatMedia: m.clean }))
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

test('los archivos de R2 se limpian después: solo se borran cuando sus mensajes ya no existen', async () => {
  m.sent = [{ attachments: [{ path: 'k/c/a.jpg' }, { path: 'v60/k/c/m/0.mp4' }] }]
  m.clean.mockImplementationOnce(async () => { expect(m.rpc).toHaveBeenCalledWith('delete_my_account') })
  m.rpc.mockClear(); await deleteMyAccount('u1')
  expect(m.old).toHaveBeenCalledWith(['k/c/a.jpg'])
  expect(m.clean).toHaveBeenCalledWith(['v60/k/c/m/0.mp4'])
})

export {}
