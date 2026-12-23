import userEvent from '@testing-library/user-event'
import { render, screen } from '@testing-library/react'
import { createFakeSupabase, fakeProfile, fakeSession } from './test/fakeSupabase.ts'

const fake = vi.hoisted(() => ({ current: null as ReturnType<typeof createFakeSupabase> | null }))
vi.mock('./data/supabase.ts', () => ({
  get supabase() {
    return fake.current!.supabase
  },
}))

const { default: App } = await import('./App.tsx')

test('sin sesión y sin sitio elegido, la app arranca preguntando dónde se escala', async () => {
  localStorage.clear()
  fake.current = createFakeSupabase()
  render(<App />)
  expect(await screen.findByRole('heading', { name: '¿Dónde escalamos hoy?' })).toBeInTheDocument()
})

test('sin sesión y con sitio elegido, la app arranca en su muro con las pestañas', async () => {
  localStorage.setItem('sitio-actual', 'x')
  fake.current = createFakeSupabase()
  // Sin muestra que cargar sale la pantalla de fallo, que también lleva las pestañas
  fake.current.client.rpc.mockResolvedValue({ data: null, error: { message: 'x' } })
  render(<App />)
  expect(await screen.findByRole('heading', { name: 'Spraywall' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Comunidad' })).toBeInTheDocument()
  localStorage.clear()
})

test('el aviso de mudanza solo sale en GitHub Pages, da la fecha, lleva a la dirección nueva y hay que aceptarlo', async () => {
  fake.current = createFakeSupabase()
  const { MudanzaAviso, NUEVA_DIRECCION, FIN_GITHUB_PAGES } = await import('./ui/MudanzaAviso.tsx')
  const { unmount } = render(<MudanzaAviso />)
  expect(screen.queryByRole('dialog')).toBeNull()
  unmount()
  vi.stubGlobal('location', { hostname: 'rlvd-climb.github.io' })
  render(<MudanzaAviso />)
  expect(screen.getByRole('dialog')).toHaveTextContent(FIN_GITHUB_PAGES)
  expect(screen.getByRole('link', { name: /spraywall-3sg/ })).toHaveAttribute('href', NUEVA_DIRECCION)
  await userEvent.click(screen.getByRole('button', { name: 'Aceptar' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  vi.unstubAllGlobals()
})

test('sin conexión y sin cuenta sale el aviso de solo lectura', async () => {
  fake.current = createFakeSupabase()
  const { OfflineBanner } = await import('./ui/OfflineBanner.tsx')
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  render(<OfflineBanner />)
  expect(screen.getByRole('status')).toHaveTextContent('Sin conexión · solo lectura')
  vi.restoreAllMocks()
})

test('con contraseña provisional sale la pantalla de contraseña nueva y al guardarla se va al muro', async () => {
  const user = userEvent.setup()
  const f = (fake.current = createFakeSupabase())
  f.state.session = fakeSession()
  f.state.profile = fakeProfile({ must_change_password: true })
  f.client.auth.updateUser.mockImplementation(async () => {
    f.state.profile = fakeProfile({ must_change_password: false })
    return { data: {}, error: null }
  })
  render(<App />)
  expect(await screen.findByRole('heading', { name: 'Contraseña nueva' })).toBeInTheDocument()
  expect(screen.queryByLabelText('Contraseña actual')).toBeNull()
  expect(screen.queryByRole('link', { name: 'Comunidad' })).toBeNull()
  expect(screen.getByRole('button', { name: 'Cerrar sesión' })).toBeInTheDocument()
  await user.type(screen.getByLabelText('Contraseña nueva'), 'Abcdef1!')
  await user.type(screen.getByLabelText('Repite la contraseña'), 'Abcdef1!')
  await user.click(screen.getByRole('button', { name: 'Guardar contraseña' }))
  expect(f.client.auth.updateUser).toHaveBeenCalledWith({ password: 'Abcdef1!' })
  expect(await screen.findByRole('heading', { name: 'Spraywall' })).toBeInTheDocument()
  expect(window.location.pathname).toBe('/')
})
