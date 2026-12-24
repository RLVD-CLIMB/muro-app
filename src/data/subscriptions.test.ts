import { createFakeSupabase } from '../test/fakeSupabase.ts'

const fake = vi.hoisted(() => ({ current: null as ReturnType<typeof createFakeSupabase> | null }))
vi.mock('./supabase.ts', () => ({ get supabase() { return fake.current!.client } }))
const { requestPlan } = await import('./subscriptions.ts')

test('pedir un plan dos veces es lo mismo que una; cualquier otro fallo se dice', async () => {
  fake.current = createFakeSupabase()
  const insert = vi.fn(async (_row: object): Promise<{ error: { code: string } | null }> => ({ error: null }))
  fake.current.client.from = vi.fn(() => ({ insert })) as never
  await requestPlan('sitio')
  expect(insert).toHaveBeenCalledWith({ plan: 'sitio' })
  insert.mockResolvedValueOnce({ error: { code: '23505' } })
  await expect(requestPlan('sitio')).resolves.toBeUndefined()
  insert.mockResolvedValueOnce({ error: { code: '42501' } })
  await expect(requestPlan('sitio')).rejects.toThrow('No se pudo pedir. Vuelve a intentarlo')
})
