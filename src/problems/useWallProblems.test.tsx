import { renderHook, waitFor } from '@testing-library/react'

const m = vi.hoisted(() => ({ loadVersion: vi.fn(), listProblems: vi.fn(async () => []) }))
vi.mock('../data/wallsApi.ts', () => ({ loadVersion: m.loadVersion }))
vi.mock('../data/problems.ts', () => ({ listProblems: m.listProblems }))
vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => ({ profile: null }) }))

const { useWallProblems } = await import('./useWallProblems.ts')

test('al cambiar de pared no enseña los datos de la anterior mientras carga', async () => {
  m.loadVersion.mockResolvedValueOnce({ version: { id: 'a' } }).mockReturnValue(new Promise(() => {}))
  const { result, rerender } = renderHook(({ id }) => useWallProblems(id), { initialProps: { id: 'a' } })
  await waitFor(() => expect(result.current.data.state).toBe('listo'))
  rerender({ id: 'b' })
  expect(result.current.data).toEqual({ state: 'cargando' })
})
