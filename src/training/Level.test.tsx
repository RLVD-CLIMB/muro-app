import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { choose } from '../test/menu.ts'

const api = vi.hoisted(() => ({ setClimbLevel: vi.fn(async (..._a: unknown[]) => {}) }))
vi.mock('../data/training.ts', () => api)
const auth = vi.hoisted(() => ({ profile: { id: 'u1' }, refreshProfile: vi.fn(async () => {}) }))
vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => auth }))

const { LevelPicker } = await import('./Level.tsx')

test('cada uno indica su nivel', async () => {
  const user = userEvent.setup()
  render(<LevelPicker />)
  await choose(user, 'Mi nivel', 'Intermedio')
  expect(api.setClimbLevel).toHaveBeenCalledWith('u1', 'intermedio')
  expect(auth.refreshProfile).toHaveBeenCalled()
})
