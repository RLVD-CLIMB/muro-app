import { act, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'

const api = vi.hoisted(() => ({ n: 0, countPending: vi.fn(async () => api.n), cb: () => {}, stop: vi.fn() }))
vi.mock('../data/siteRequests.ts', () => ({ countPendingRequests: api.countPending, watchRequests: (cb: () => void) => { api.cb = cb; return api.stop } }))
vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => ({ profile: { display_name: 'Yo' } }) }))
const { RequestsWatch } = await import('./RequestsWatch.tsx')
const { ProfileButton } = await import('../ui/ProfileButton.tsx')
const app = (owner: boolean) => <MemoryRouter>{owner && <RequestsWatch />}<ProfileButton /></MemoryRouter>

test('una solicitud que llega con la app abierta marca el botón del perfil, y al revisarla se quita', async () => {
  const view = render(app(true))
  expect(await screen.findByRole('link', { name: 'Perfil' })).toBeInTheDocument()
  api.n = 1
  act(() => api.cb())
  expect(await screen.findByRole('link', { name: 'Perfil, 1 solicitud por revisar' })).toHaveTextContent('1')
  api.n = 2
  act(() => api.cb())
  expect(await screen.findByRole('link', { name: 'Perfil, 2 solicitudes por revisar' })).toBeInTheDocument()
  // Sin conexión se queda lo último que se sabía
  api.countPending.mockRejectedValueOnce(new Error('red'))
  await act(async () => api.cb())
  expect(screen.getByRole('link', { name: 'Perfil, 2 solicitudes por revisar' })).toBeInTheDocument()
  // Al salir de la cuenta no queda la marca para la siguiente
  view.rerender(app(false))
  expect(api.stop).toHaveBeenCalled()
  expect(screen.getByRole('link', { name: 'Perfil' })).toBeInTheDocument()
})
