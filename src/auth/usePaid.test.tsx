import { act, renderHook, waitFor } from '@testing-library/react'

const api = vi.hoisted(() => ({ paidAccounts: vi.fn(), listPlanRequests: vi.fn(), requestPlan: vi.fn(), dropPlanRequests: vi.fn(async () => {}) }))
vi.mock('../data/subscriptions.ts', () => api)
const auth = vi.hoisted(() => ({ profile: { id: 'u' } as { id: string } | null }))
vi.mock('./AuthProvider.tsx', () => ({ useAuth: () => auth }))
const { usePaid } = await import('./usePaid.ts')

beforeEach(() => {
  vi.clearAllMocks()
  api.listPlanRequests.mockResolvedValue([{ userId: 'u', plan: 'entrenador', since: '2026-12-24T10:00:00Z' }])
  api.requestPlan.mockResolvedValue(undefined)
})

test('apagadas, o si no se puede saber, no se enseña nada de pagos', async () => {
  api.paidAccounts.mockResolvedValue(false)
  const off = renderHook(() => usePaid())
  await waitFor(() => expect(api.paidAccounts).toHaveBeenCalledTimes(1))
  expect(off.result.current).toBeNull()
  api.paidAccounts.mockRejectedValue(new Error('red'))
  const failed = renderHook(() => usePaid())
  await waitFor(() => expect(api.paidAccounts).toHaveBeenCalledTimes(2))
  expect(failed.result.current).toBeNull()
  expect(api.listPlanRequests).not.toHaveBeenCalled()
})

test('encendidas: lo que ya ha pedido, y pedir otro lo apunta sin recargar', async () => {
  api.paidAccounts.mockResolvedValue(true)
  const { result } = renderHook(() => usePaid())
  await waitFor(() => expect(result.current).not.toBeNull())
  expect(api.listPlanRequests).toHaveBeenCalledWith('u')
  expect([...result.current!.asked.keys()]).toEqual(['entrenador'])
  await act(() => result.current!.want('sitio'))
  expect(api.requestPlan).toHaveBeenCalledWith('sitio')
  expect([...result.current!.asked.keys()]).toEqual(['entrenador', 'sitio'])
  api.requestPlan.mockRejectedValue(new Error('No se pudo pedir'))
  await expect(act(() => result.current!.want('basica'))).rejects.toThrow('No se pudo pedir')
  expect(result.current!.asked.has('basica')).toBe(false)
  await act(() => result.current!.drop('entrenador'))
  expect(api.dropPlanRequests).toHaveBeenCalledWith('u', 'entrenador')
  expect([...result.current!.asked.keys()]).toEqual(['sitio'])
})
