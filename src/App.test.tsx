import { render, screen } from '@testing-library/react'
import { createFakeSupabase } from './test/fakeSupabase.ts'

const fake = vi.hoisted(() => ({ current: null as ReturnType<typeof createFakeSupabase> | null }))
vi.mock('./data/supabase.ts', () => ({
  get supabase() {
    return fake.current!.client
  },
}))

const { default: App } = await import('./App.tsx')

test('sin sesión, la app arranca en el muro público con las pestañas', async () => {
  fake.current = createFakeSupabase()
  render(<App />)
  expect(await screen.findByRole('heading', { name: 'Spraywall' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Comunidad' })).toBeInTheDocument()
})

test('el aviso de mudanza solo sale en GitHub Pages y lleva a la dirección nueva', async () => {
  fake.current = createFakeSupabase()
  const { MudanzaAviso, NUEVA_DIRECCION } = await import('./ui/MudanzaAviso.tsx')
  const { unmount } = render(<MudanzaAviso />)
  expect(screen.queryByRole('link', { name: /se ha mudado/ })).toBeNull()
  unmount()
  vi.stubGlobal('location', { hostname: 'rlvd-climb.github.io' })
  render(<MudanzaAviso />)
  expect(screen.getByRole('link', { name: /se ha mudado/ })).toHaveAttribute('href', NUEVA_DIRECCION)
  vi.unstubAllGlobals()
})

test('sin conexión sale el aviso de solo lectura', async () => {
  fake.current = createFakeSupabase()
  const { OfflineBanner } = await import('./ui/OfflineBanner.tsx')
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  render(<OfflineBanner />)
  expect(screen.getByRole('status')).toHaveTextContent('Sin conexión')
  vi.restoreAllMocks()
})
