import { renderHook, waitFor } from '@testing-library/react'

const api = vi.hoisted(() => ({ getPlans: vi.fn() }))
vi.mock('../data/subscriptions.ts', () => api)
const auth = vi.hoisted(() => ({ profile: { id: 'u', is_admin: false } as { id: string; is_admin: boolean } | null }))
vi.mock('./AuthProvider.tsx', () => ({ useAuth: () => auth }))
const { useBasic } = await import('./useBasic.ts')

test('sin ningún plan, solo lectura', async () => {
  api.getPlans.mockResolvedValue([])
  const { result } = renderHook(() => useBasic())
  await waitFor(() => expect(result.current).toBe(false))
})

test('con plan, sin cuenta o si falla la lectura, no se bloquea', async () => {
  api.getPlans.mockRejectedValue(new Error('x'))
  const failed = renderHook(() => useBasic())
  await waitFor(() => expect(api.getPlans).toHaveBeenCalled())
  expect(failed.result.current).toBe(true)
  auth.profile = null
  expect(renderHook(() => useBasic()).result.current).toBe(true)
})
