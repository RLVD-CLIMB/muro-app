const api = vi.hoisted(() => ({ rpc: vi.fn(), update: vi.fn() }))
vi.mock('./supabase.ts', () => ({
  supabase: { rpc: api.rpc, from: () => ({ update: () => ({ eq: () => ({ select: api.update }) }) }) },
}))
const { joinGroup, openAccount, updateNames } = await import('./profiles.ts')
const extra = { last_name: '', nickname: 'Lagartija' }

test('con un usuario cogido no se entra ni se abre la cuenta', async () => {
  api.rpc.mockResolvedValue({ data: false, error: null })
  await expect(openAccount('Ane', extra)).rejects.toThrow('ya está cogido')
  await expect(joinGroup('123456', 'Ane', extra)).rejects.toThrow('ya está cogido')
  expect(api.rpc.mock.calls.every(([name]) => name === 'nickname_free')).toBe(true)
})

test('al cambiarlo en el perfil, la base dice que ya existe', async () => {
  api.update.mockResolvedValue({ data: null, error: { code: '23505' } })
  await expect(updateNames('u1', { first_name: 'Ane', last_name: '', nickname: 'Lagartija' })).rejects.toThrow('ya está cogido')
})
export {}
