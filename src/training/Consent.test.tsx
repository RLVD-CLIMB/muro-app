import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const api = vi.hoisted(() => ({ setTrainingConsent: vi.fn(async (..._a: unknown[]) => {}) }))
vi.mock('../data/training.ts', () => api)
const auth = vi.hoisted(() => ({ profile: { id: 'u1', training_consent_at: '2027-01-01T00:00:00Z' as string | null }, refreshProfile: vi.fn(async () => {}) }))
vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => auth }))

const { TrainingConsent } = await import('./Consent.tsx')

test('en Perfil se quita el permiso de datos del entreno', async () => {
  const user = userEvent.setup()
  render(<TrainingConsent />)
  const sw = screen.getByRole('switch', { name: 'Usar mis entrenamientos de forma anónima' })
  expect(sw).toBeChecked()
  await user.click(sw)
  expect(api.setTrainingConsent).toHaveBeenCalledWith('u1', false)
  expect(auth.refreshProfile).toHaveBeenCalled()
})
