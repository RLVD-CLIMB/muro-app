import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import type { MockInstance } from 'vitest'
import { cacheOwner } from '../data/offlineCache.ts'
import { createFakeSupabase, fakeProfile, fakeSession } from '../test/fakeSupabase.ts'

const fake = vi.hoisted(() => ({ current: null as ReturnType<typeof createFakeSupabase> | null }))
vi.mock('../data/supabase.ts', () => ({
  get supabase() {
    return fake.current!.supabase
  },
}))

// Importar después del mock
const { AuthProvider } = await import('./AuthProvider.tsx')
const { AppRoutes } = await import('../routes.tsx')
const { keepInvite, keptInvite } = await import('../data/siteInvites.ts')

function Where() {
  const loc = useLocation()
  return <output data-testid="ruta">{loc.pathname + loc.search}</output>
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <AppRoutes />
        <Where />
      </AuthProvider>
    </MemoryRouter>,
  )
}

const ruta = () => screen.getByTestId('ruta').textContent

beforeEach(() => {
  localStorage.clear()
  fake.current = createFakeSupabase()
  vi.unstubAllEnvs()
})

/** En la principal, con la sesión de ese miembro */
const atHomeAs = (name: string) =>
  waitFor(() => expect(document.querySelector('main.home')).toHaveAttribute('data-miembro', name))

describe('qué pantalla ve cada uno', () => {
  test('sin sesión se ve la pantalla de elegir sitio, sin pedir cuenta', async () => {
    renderAt('/')
    expect(await screen.findByRole('heading', { name: '¿Dónde escalamos hoy?' })).toBeInTheDocument()
    expect(document.querySelector('main')).not.toHaveAttribute('data-miembro')
  })

  test('miembro del grupo, ve su nombre', async () => {
    fake.current!.state.session = fakeSession()
    fake.current!.state.profile = fakeProfile()
    renderAt('/')
    await atHomeAs('Yo')
  })

  test('Crear sin sesión enseña una muestra y abre la ventana de crear cuenta encima, con X para cerrarla', async () => {
    const user = userEvent.setup()
    localStorage.setItem('sitio-actual', 'x')
    fake.current!.client.rpc.mockResolvedValue({ data: null, error: { message: 'x' } })
    renderAt('/')
    await user.click(await screen.findByRole('link', { name: 'Crear' }))
    expect(await screen.findByRole('heading', { name: 'Crear' })).toBeInTheDocument()
    expect(ruta()).toBe('/bloques/nuevo')
    await user.click(screen.getByRole('button', { name: 'Crear cuenta' }))
    const ventana = await screen.findByRole('dialog', { name: 'Crear cuenta' })
    expect(screen.getByRole('link', { name: 'Bloques' })).toBeInTheDocument()
    await user.click(within(ventana).getByRole('button', { name: 'Cerrar' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ya tengo cuenta' }))
    expect(await screen.findByRole('dialog', { name: 'Entrar' })).toBeInTheDocument()
  })

  test('una pantalla de miembros sin sesión lleva a entrar y recuerda adónde volver', async () => {
    renderAt('/admin')
    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument()
    expect(ruta()).toBe('/login?volver=%2Fadmin')
  })

  test('con sesión pero sin unirse, una pantalla de miembros lleva a unirse', async () => {
    fake.current!.state.session = fakeSession()
    renderAt('/admin')
    expect(await screen.findByRole('heading', { name: 'Unirse al grupo' })).toBeInTheDocument()
  })

  test('si no se puede leer el perfil (sin red), ofrece reintentar en vez de mandar a unirse', async () => {
    const user = userEvent.setup()
    fake.current!.state.session = fakeSession()
    fake.current!.state.profile = fakeProfile()
    fake.current!.maybeSingle.mockResolvedValueOnce({ data: null, error: { message: 'Failed to fetch' } })
    renderAt('/perfil')
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo comprobar tu cuenta')
    expect(ruta()).toBe('/perfil')
    await user.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByRole('heading', { name: 'Yo' })).toBeInTheDocument()
  })

  test('la zona de admin no se abre a un miembro normal', async () => {
    fake.current!.state.session = fakeSession()
    fake.current!.state.profile = fakeProfile({ is_admin: false })
    renderAt('/admin')
    await atHomeAs('Yo')
    expect(screen.queryByRole('heading', { name: 'Administración' })).not.toBeInTheDocument()
  })

  test('el admin entra en la zona de admin', async () => {
    fake.current!.state.session = fakeSession()
    fake.current!.state.profile = fakeProfile({ is_admin: true })
    renderAt('/admin')
    expect(await screen.findByRole('heading', { name: 'Administración' })).toBeInTheDocument()
  })

  test('con sesión de miembro, /login lleva a la principal', async () => {
    fake.current!.state.session = fakeSession()
    fake.current!.state.profile = fakeProfile()
    renderAt('/login')
    await atHomeAs('Yo')
  })

  test('al cerrar sesión no quedan en el móvil las fotos de las paredes ni el enlace para llevar un rocódromo', async () => {
    const drop = vi.fn(async () => true)
    vi.stubGlobal('caches', { delete: drop })
    keepInvite('a'.repeat(64))
    fake.current!.state.session = fakeSession()
    fake.current!.state.profile = fakeProfile()
    renderAt('/perfil')
    await userEvent.click(await screen.findByRole('button', { name: 'Cerrar sesión' }))
    await waitFor(() => expect(drop).toHaveBeenCalledWith('fotos-v1'))
    expect(keptInvite()).toBeNull()
    vi.unstubAllGlobals()
  })

  test('cerrar sesión (desde el perfil) deja en la principal como visitante', async () => {
    fake.current!.state.session = fakeSession()
    fake.current!.state.profile = fakeProfile()
    renderAt('/perfil')
    await userEvent.click(await screen.findByRole('button', { name: 'Cerrar sesión' }))
    expect(fake.current!.client.auth.signOut).toHaveBeenCalled()
    fake.current!.state.profile = null
    fake.current!.emitAuth('SIGNED_OUT', null)
    expect(await screen.findByRole('link', { name: 'Entrar o crear cuenta' })).toBeInTheDocument()
  })
})

describe('sin cobertura y con el acceso caducado', () => {
  const KEY = 'sb-proyecto-auth-token'
  const down = { name: 'AuthRetryableFetchError', message: 'Failed to fetch' }
  const stored = () => localStorage.getItem(KEY)
  let line: MockInstance<() => boolean>

  /** La librería no puede renovar el acceso: contesta «sin sesión», aunque siga guardada en el móvil */
  beforeEach(() => {
    line = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    vi.stubEnv('VITE_SUPABASE_URL', 'https://proyecto.supabase.test')
    localStorage.setItem(KEY, JSON.stringify({ ...fakeSession(), refresh_token: 'r', expires_at: 1 }))
    localStorage.setItem('sw-cache:u1:perfil:u1', JSON.stringify(fakeProfile()))
    fake.current!.maybeSingle.mockResolvedValue({ data: null, error: down })
    fake.current!.client.auth.getSession.mockResolvedValue({ data: { session: null }, error: down } as never)
  })
  afterEach(() => { line.mockRestore() })

  test('sigue dentro, con lo guardado en el móvil, sin esperar a que la librería se rinda', async () => {
    fake.current!.client.auth.getSession.mockReturnValue(new Promise(() => {}))
    renderAt('/perfil')
    expect(await screen.findByRole('heading', { name: 'Yo' })).toBeInTheDocument()
    expect(cacheOwner()).toBe('u1')
  })

  test('y sigue dentro cuando la librería se rinde', async () => {
    renderAt('/perfil')
    await screen.findByRole('heading', { name: 'Yo' })
    await act(async () => {
      fake.current!.emitAuth('INITIAL_SESSION', null)
      await new Promise((done) => setTimeout(done, 5))
    })
    expect(screen.getByRole('heading', { name: 'Yo' })).toBeInTheDocument()
    expect(cacheOwner()).toBe('u1')
  })

  test('con una raya que no llega a ningún sitio, también', async () => {
    line.mockReturnValue(true)
    renderAt('/perfil')
    expect(await screen.findByRole('heading', { name: 'Yo' })).toBeInTheDocument()
  })

  test('si el servidor da la sesión por cerrada, sale', async () => {
    renderAt('/perfil')
    await screen.findByRole('heading', { name: 'Yo' })
    localStorage.removeItem(KEY)
    act(() => { fake.current!.emitAuth('SIGNED_OUT', null) })
    expect(await screen.findByRole('button', { name: 'Ya tengo cuenta' })).toBeInTheDocument()
  })

  test('cerrar sesión sale al momento y no deja la sesión en el móvil', async () => {
    fake.current!.client.auth.signOut.mockReturnValue(new Promise(() => {}))
    renderAt('/perfil')
    await userEvent.click(await screen.findByRole('button', { name: 'Cerrar sesión' }))
    expect(await screen.findByRole('link', { name: 'Entrar o crear cuenta' })).toBeInTheDocument()
    expect(stored()).toBeNull()
    expect(cacheOwner()).toBe('anon')
    expect(localStorage.getItem('sw-cache:u1:perfil:u1')).toBeNull()
  })

  test('cerrar sesión con una raya que no llega a ningún sitio también sale', async () => {
    line.mockReturnValue(true)
    fake.current!.client.auth.signOut.mockResolvedValue({ error: down } as never)
    renderAt('/perfil')
    await userEvent.click(await screen.findByRole('button', { name: 'Cerrar sesión' }))
    expect(await screen.findByRole('link', { name: 'Entrar o crear cuenta' })).toBeInTheDocument()
    expect(stored()).toBeNull()
  })
})

describe('entrar con email y contraseña', () => {
  test('entra y vuelve a la pantalla de la que venía', async () => {
    const user = userEvent.setup()
    fake.current!.client.auth.signInWithPassword.mockImplementation(async () => {
      fake.current!.state.profile = fakeProfile({ is_admin: true })
      fake.current!.emitAuth('SIGNED_IN', fakeSession())
      return { data: {}, error: null }
    })
    renderAt('/login?volver=%2Fadmin')
    await user.type(await screen.findByLabelText('Email'), 'ana@test.invalid')
    await user.type(screen.getByLabelText('Contraseña'), 'secreta123')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(fake.current!.client.auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'ana@test.invalid',
      password: 'secreta123',
    })
    expect(await screen.findByRole('heading', { name: 'Administración' })).toBeInTheDocument()
  })

  test('con el email sin confirmar manda otro código y pide confirmarlo', async () => {
    const user = userEvent.setup()
    fake.current!.client.auth.signInWithPassword.mockResolvedValue({ data: {}, error: { code: 'email_not_confirmed', message: 'Email not confirmed' } })
    renderAt('/login')
    await user.type(await screen.findByLabelText('Email'), 'ana@test.invalid')
    await user.type(screen.getByLabelText('Contraseña'), 'Secreta123!')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByRole('heading', { name: 'Confirma tu email' })).toBeInTheDocument()
    expect(fake.current!.client.auth.resend).toHaveBeenCalledWith({ type: 'signup', email: 'ana@test.invalid' })
  })

  test('«Continuar con Google» arranca el acceso con Google y vuelve a /login', async () => {
    const user = userEvent.setup()
    renderAt('/login?volver=%2Fperfil')
    await user.click(await screen.findByRole('button', { name: 'Continuar con Google' }))
    const args = fake.current!.client.auth.signInWithOAuth.mock.calls[0]?.[0] as { provider: string; options: { redirectTo: string } } | undefined
    expect(args?.provider).toBe('google')
    expect(args?.options.redirectTo).toMatch(/\/login\?volver=%2Fperfil$/)
  })

  test('si Google falla, avisa', async () => {
    const user = userEvent.setup()
    fake.current!.client.auth.signInWithOAuth.mockResolvedValue({ data: {}, error: { message: 'x' } })
    renderAt('/login')
    await user.click(await screen.findByRole('button', { name: 'Continuar con Google' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo conectar con Google')
  })

  test('contraseña incorrecta muestra un aviso', async () => {
    const user = userEvent.setup()
    fake.current!.client.auth.signInWithPassword.mockResolvedValue({ data: {}, error: { message: 'Invalid login credentials' } })
    renderAt('/login')
    await user.type(await screen.findByLabelText('Email'), 'ana@test.invalid')
    await user.type(screen.getByLabelText('Contraseña'), 'mala1234')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Email o contraseña incorrectos')
  })
})

test('al tercer fallo avisa, y al quinto bloquea sin volver a preguntar', async () => {
  const user = userEvent.setup()
  localStorage.clear()
  const signIn = fake.current!.client.auth.signInWithPassword
  signIn.mockResolvedValue({ data: {}, error: { code: 'invalid_credentials', message: 'Invalid login credentials' } })
  renderAt('/login')
  await user.type(await screen.findByLabelText('Email'), 'ana@test.invalid')
  await user.type(screen.getByLabelText('Contraseña'), 'mala1234')
  const enter = () => user.click(screen.getByRole('button', { name: 'Entrar' }))
  await enter(); await enter()
  expect(screen.getByRole('alert')).toHaveTextContent(/^Email o contraseña incorrectos$/)
  await enter()
  expect(screen.getByRole('alert')).toHaveTextContent('Te quedan 2 intentos')
  await enter(); await enter()
  expect(screen.getByRole('alert')).toHaveTextContent('Demasiados intentos. Vuelve a probar dentro de una hora.')
  await enter()
  expect(signIn).toHaveBeenCalledTimes(5)
  localStorage.clear()
})

describe('crear cuenta', () => {
  async function steps(user: ReturnType<typeof userEvent.setup>, code: string, name: string) {
    await user.type(screen.getByLabelText('Código de invitación'), code)
    await user.click(screen.getByRole('button', { name: 'Siguiente' }))
    await user.type(screen.getByLabelText('Tu nombre'), name)
    await user.type(screen.getByLabelText('Email'), 'ana@test.invalid')
    await user.click(screen.getByRole('button', { name: 'Siguiente' }))
  }

  async function fillSignup(user: ReturnType<typeof userEvent.setup>, code = '123456') {
    await user.click(await screen.findByRole('button', { name: 'Crear cuenta' }))
    await steps(user, code, ' Ana ')
    await user.type(screen.getByLabelText('Contraseña'), 'Secreta123!')
    await user.click(screen.getByRole('button', { name: 'Crear mi cuenta' }))
  }

  test('con demasiados intentos al unirse lo dice', async () => {
    const user = userEvent.setup()
    fake.current!.client.rpc.mockResolvedValue({ data: null, error: { message: 'Demasiados intentos, prueba más tarde' } })
    fake.current!.client.auth.signUp.mockImplementation(async () => {
      fake.current!.emitAuth('SIGNED_IN', fakeSession())
      return { data: { session: fakeSession() }, error: null }
    })
    renderAt('/login')
    await fillSignup(user)
    expect(fake.current!.client.rpc).toHaveBeenCalledWith('join_group', { code: '123456', name: 'Ana' })
    expect(fake.current!.client.rpc).not.toHaveBeenCalledWith('check_invite_code', expect.anything())
  })

  test('con el código bueno crea la cuenta, se une al grupo y entra', async () => {
    const user = userEvent.setup()
    fake.current!.client.rpc.mockImplementation(async () => {
      fake.current!.state.profile = fakeProfile({ display_name: 'Ana' })
      return { data: fake.current!.state.profile, error: null }
    })
    fake.current!.client.auth.signUp.mockImplementation(async () => {
      fake.current!.emitAuth('SIGNED_IN', fakeSession())
      return { data: { session: fakeSession() }, error: null }
    })
    renderAt('/login')
    await fillSignup(user)
    expect(fake.current!.client.auth.signUp).toHaveBeenCalledWith({ email: 'ana@test.invalid', password: 'Secreta123!' })
    expect(fake.current!.client.rpc).toHaveBeenCalledWith('join_group', { code: '123456', name: 'Ana' })
    await atHomeAs('Ana')
  })

  test('si hace falta código, no ofrece entrar sin él', async () => {
    const user = userEvent.setup()
    fake.current!.client.rpc.mockResolvedValue({ data: true, error: null })
    renderAt('/login')
    await user.click(await screen.findByRole('button', { name: 'Crear cuenta' }))
    expect(screen.getByText(/de momento solo se entra con código/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'No tengo código' })).not.toBeInTheDocument()
  })

  test('sin código abre la cuenta gratuita', async () => {
    const user = userEvent.setup()
    fake.current!.client.rpc.mockImplementation(async (name: string) => ({ data: name === 'open_account' ? { id: 'u1' } : name === 'code_required' ? false : null, error: null }))
    fake.current!.client.auth.signUp.mockImplementation(async () => {
      fake.current!.emitAuth('SIGNED_IN', fakeSession())
      return { data: { session: fakeSession() }, error: null }
    })
    renderAt('/login')
    await user.click(await screen.findByRole('button', { name: 'Crear cuenta' }))
    await user.type(screen.getByLabelText('Código de invitación'), '123')
    await user.click(await screen.findByRole('button', { name: 'No tengo código' }))
    await user.type(screen.getByLabelText('Tu nombre'), 'Ana')
    await user.type(screen.getByLabelText('Email'), 'ana@test.invalid')
    await user.click(screen.getByRole('button', { name: 'Siguiente' }))
    await user.type(screen.getByLabelText('Contraseña'), 'Secreta123!')
    await user.click(screen.getByRole('button', { name: 'Crear mi cuenta' }))
    await waitFor(() => expect(fake.current!.client.rpc).toHaveBeenCalledWith('open_account', { name: 'Ana' }))
    expect(fake.current!.client.rpc).not.toHaveBeenCalledWith('join_group', expect.anything())
  })

  test('si el email ya tiene cuenta, lo dice', async () => {
    const user = userEvent.setup()
    fake.current!.client.rpc.mockResolvedValue({ data: true, error: null })
    fake.current!.client.auth.signUp.mockResolvedValue({ data: {}, error: { message: 'User already registered' } })
    renderAt('/login')
    await fillSignup(user)
    expect(await screen.findByRole('alert')).toHaveTextContent('Ya existe una cuenta con ese email')
  })

  test('si el código no vale, la cuenta queda creada y pasa a unirse con otro código', async () => {
    const user = userEvent.setup()
    fake.current!.client.rpc.mockResolvedValue({ data: null, error: null })
    fake.current!.client.auth.signUp.mockImplementation(async () => {
      fake.current!.emitAuth('SIGNED_IN', fakeSession())
      return { data: { session: fakeSession() }, error: null }
    })
    renderAt('/login')
    await fillSignup(user)
    expect(await screen.findByRole('heading', { name: 'Unirse al grupo' })).toBeInTheDocument()
  })

  test('una contraseña débil marca lo que falta y no deja crear la cuenta', async () => {
    const user = userEvent.setup()
    fake.current!.client.rpc.mockResolvedValue({ data: true, error: null })
    renderAt('/login')
    await user.click(await screen.findByRole('button', { name: 'Crear cuenta' }))
    await steps(user, '123456', 'Ana')
    await user.type(screen.getByLabelText('Contraseña'), 'secreta123')
    expect(screen.getByRole('button', { name: 'Crear mi cuenta' })).toBeDisabled()
    expect(screen.getByText('Una mayúscula')).not.toHaveClass('ok')
    expect(screen.getByText('Un número')).toHaveClass('ok')
    expect(fake.current!.client.auth.signUp).not.toHaveBeenCalled()
  })

  test('si Supabase rechaza la contraseña por débil, lo explica', async () => {
    const user = userEvent.setup()
    fake.current!.client.rpc.mockResolvedValue({ data: true, error: null })
    fake.current!.client.auth.signUp.mockResolvedValue({ data: {}, error: { code: 'weak_password', message: 'Password is known to be weak' } })
    renderAt('/login')
    await fillSignup(user)
    expect(await screen.findByRole('alert')).toHaveTextContent('no cumple los requisitos')
  })

  test('sin sesión tras registrarse pide el código del email, lo confirma y se une', async () => {
    const user = userEvent.setup()
    fake.current!.client.rpc.mockImplementation(async () => {
      fake.current!.state.profile = fakeProfile({ display_name: 'Ana' })
      return { data: fake.current!.state.profile, error: null }
    })
    fake.current!.client.auth.signUp.mockResolvedValue({ data: { session: null, user: { id: 'u1' } }, error: null })
    fake.current!.client.auth.verifyOtp.mockImplementation(async () => {
      fake.current!.emitAuth('SIGNED_IN', fakeSession())
      return { data: {}, error: null }
    })
    renderAt('/login')
    await fillSignup(user)
    expect(await screen.findByRole('heading', { name: 'Confirma tu email' })).toBeInTheDocument()
    expect(screen.getByText(/Si ya tenías cuenta, entra con tu contraseña/)).toBeInTheDocument()
    expect(fake.current!.client.rpc).not.toHaveBeenCalledWith('join_group', expect.anything())
    await user.type(screen.getByLabelText('Código del email'), '123456')
    await user.click(screen.getByRole('button', { name: 'Confirmar' }))
    expect(fake.current!.client.auth.verifyOtp).toHaveBeenCalledWith({ email: 'ana@test.invalid', token: '123456', type: 'signup' })
    expect(fake.current!.client.rpc).toHaveBeenCalledWith('join_group', { code: '123456', name: 'Ana' })
    await atHomeAs('Ana')
  })

  test('un código del email erróneo lo dice y no une', async () => {
    const user = userEvent.setup()
    fake.current!.client.rpc.mockResolvedValue({ data: true, error: null })
    fake.current!.client.auth.signUp.mockResolvedValue({ data: { session: null }, error: null })
    fake.current!.client.auth.verifyOtp.mockResolvedValue({ data: {}, error: { message: 'Token has expired or is invalid' } })
    renderAt('/login')
    await fillSignup(user)
    await user.type(await screen.findByLabelText('Código del email'), '000000')
    await user.click(screen.getByRole('button', { name: 'Confirmar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Código incorrecto o caducado')
    expect(fake.current!.client.rpc).not.toHaveBeenCalledWith('join_group', expect.anything())
  })

  test('puede pedir otro código', async () => {
    const user = userEvent.setup()
    fake.current!.client.rpc.mockResolvedValue({ data: true, error: null })
    fake.current!.client.auth.signUp.mockResolvedValue({ data: { session: null }, error: null })
    renderAt('/login')
    await fillSignup(user)
    await user.click(await screen.findByRole('button', { name: 'Enviarme otro código' }))
    expect(fake.current!.client.auth.resend).toHaveBeenCalledWith({ type: 'signup', email: 'ana@test.invalid' })
  })

  test('la contraseña necesita al menos 8 caracteres', async () => {
    renderAt('/login')
    await userEvent.click(await screen.findByRole('button', { name: 'Crear cuenta' }))
    await userEvent.type(screen.getByLabelText('Código de invitación'), '123456')
    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    await userEvent.type(screen.getByLabelText('Tu nombre'), 'Ana')
    await userEvent.type(screen.getByLabelText('Email'), 'ana@test.invalid')
    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    expect(screen.getByLabelText('Contraseña')).toHaveAttribute('minLength', '8')
  })
})

describe('olvidé mi contraseña', () => {
  test('sin correo configurado, indica pedir ayuda al admin', async () => {
    vi.stubEnv('VITE_PASSWORD_RESET_ENABLED', 'false')
    const user = userEvent.setup()
    renderAt('/login')
    await user.click(await screen.findByRole('button', { name: '¿Olvidaste tu contraseña?' }))
    expect(screen.getByText(/Pide al admin/)).toBeInTheDocument()
    expect(fake.current!.client.auth.resetPasswordForEmail).not.toHaveBeenCalled()
  })

  test('con correo configurado, envía el enlace', async () => {
    vi.stubEnv('VITE_PASSWORD_RESET_ENABLED', 'true')
    const user = userEvent.setup()
    renderAt('/login')
    await user.click(await screen.findByRole('button', { name: '¿Olvidaste tu contraseña?' }))
    await user.type(screen.getByLabelText('Email'), 'ana@test.invalid')
    await user.click(screen.getByRole('button', { name: 'Enviarme el enlace' }))
    expect(fake.current!.client.auth.resetPasswordForEmail).toHaveBeenCalledWith('ana@test.invalid', {
      redirectTo: expect.stringMatching(/\/restablecer$/),
    })
    expect(await screen.findByText(/te hemos enviado un enlace/)).toBeInTheDocument()
  })
})

describe('crear contraseña nueva desde el enlace', () => {
  test('con un enlace válido cambia la contraseña', async () => {
    const user = userEvent.setup()
    renderAt('/restablecer?token_hash=abc&type=recovery')
    await waitFor(() =>
      expect(fake.current!.client.auth.verifyOtp).toHaveBeenCalledWith({ token_hash: 'abc', type: 'recovery' }))
    expect(fake.current!.client.auth.verifyOtp).toHaveBeenCalledTimes(1)
    await user.type(await screen.findByLabelText('Contraseña nueva'), 'Nueva12345!')
    await user.type(screen.getByLabelText('Repite la contraseña'), 'Nueva12345!')
    await user.click(screen.getByRole('button', { name: 'Guardar contraseña' }))
    expect(fake.current!.client.auth.updateUser).toHaveBeenCalledWith({ password: 'Nueva12345!' })
    expect(await screen.findByText('Contraseña cambiada')).toBeInTheDocument()
  })

  test('si las contraseñas no coinciden, avisa', async () => {
    const user = userEvent.setup()
    renderAt('/restablecer?token_hash=abc&type=recovery')
    await user.type(await screen.findByLabelText('Contraseña nueva'), 'Nueva12345!')
    await user.type(screen.getByLabelText('Repite la contraseña'), 'otra123456')
    await user.click(screen.getByRole('button', { name: 'Guardar contraseña' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Las contraseñas no coinciden')
    expect(fake.current!.client.auth.updateUser).not.toHaveBeenCalled()
  })

  test('un enlace caducado lo dice', async () => {
    fake.current!.client.auth.verifyOtp.mockResolvedValue({ data: {}, error: { message: 'expired' } })
    renderAt('/restablecer?token_hash=viejo&type=recovery')
    expect(await screen.findByRole('alert')).toHaveTextContent('El enlace no es válido o ha caducado')
  })
})

describe('unirse al grupo (cuenta sin perfil)', () => {
  beforeEach(() => {
    fake.current!.state.session = fakeSession()
  })

  test('pide apellido y nombre de usuario y los guarda al unirse', async () => {
    const user = userEvent.setup()
    fake.current!.client.rpc.mockImplementation(async () => {
      fake.current!.state.profile = fakeProfile({ display_name: 'Ana' })
      return { data: fake.current!.state.profile, error: null }
    })
    renderAt('/unirse')
    await user.type(await screen.findByLabelText('Código de invitación'), '123456')
    await user.type(screen.getByLabelText('Tu nombre'), 'Ana')
    await user.type(screen.getByLabelText('Apellido'), 'Gil')
    await user.type(screen.getByLabelText('Nombre de usuario'), 'Nube')
    await user.click(screen.getByRole('button', { name: 'Unirme' }))
    await waitFor(() => expect(fake.current!.maybeSingle).toHaveBeenCalled())
  })

  test('con una cuenta de Google, el nombre viene puesto', async () => {
    fake.current!.state.session = { ...fakeSession(), user: { id: 'u1', email: 'yo@test.invalid', user_metadata: { given_name: 'Marta', name: 'Marta Gil' } } }
    renderAt('/unirse')
    expect(await screen.findByLabelText('Tu nombre')).toHaveValue('Marta')
  })

  test('un código erróneo muestra un aviso', async () => {
    const user = userEvent.setup()
    fake.current!.client.rpc.mockResolvedValue({ data: null, error: null })
    renderAt('/unirse')
    await user.type(await screen.findByLabelText('Código de invitación'), '000000')
    await user.type(screen.getByLabelText('Tu nombre'), 'Ana')
    await user.click(screen.getByRole('button', { name: 'Unirme' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Código de invitación no válido')
  })

  test('con el código bueno entra en la app', async () => {
    const user = userEvent.setup()
    fake.current!.client.rpc.mockImplementation(async () => {
      fake.current!.state.profile = fakeProfile({ display_name: 'Ana' })
      return { data: fake.current!.state.profile, error: null }
    })
    renderAt('/unirse')
    await user.type(await screen.findByLabelText('Código de invitación'), '123456')
    await user.type(screen.getByLabelText('Tu nombre'), ' Ana ')
    await user.click(screen.getByRole('button', { name: 'Unirme' }))
    expect(fake.current!.client.rpc).toHaveBeenCalledWith('join_group', { code: '123456', name: 'Ana' })
    await atHomeAs('Ana')
  })

  test('quien ya es miembro no ve la pantalla de unirse', async () => {
    fake.current!.state.profile = fakeProfile()
    renderAt('/unirse')
    await atHomeAs('Yo')
  })
})

describe('volver adonde se iba tras entrar o unirse', () => {
  const destino = '/bloques/nuevo'
  const volver = encodeURIComponent('/restablecer?x=1')

  test('con cuenta sin unirse, una pantalla con volver lo conserva al ir a unirse', async () => {
    fake.current!.state.session = fakeSession()
    renderAt(`/login?volver=${volver}`)
    expect(await screen.findByRole('heading', { name: 'Unirse al grupo' })).toBeInTheDocument()
    expect(ruta()).toBe(`/unirse?volver=${volver}`)
  })

  test('al unirse se vuelve a la ruta pedida', async () => {
    const user = userEvent.setup()
    fake.current!.state.session = fakeSession()
    fake.current!.client.rpc.mockImplementation(async () => {
      fake.current!.state.profile = fakeProfile({ display_name: 'Ana' })
      return { data: fake.current!.state.profile, error: null }
    })
    renderAt(`/unirse?volver=${volver}`)
    await user.type(await screen.findByLabelText('Código de invitación'), '123456')
    await user.type(screen.getByLabelText('Tu nombre'), 'Ana')
    await user.click(screen.getByRole('button', { name: 'Unirme' }))
    await waitFor(() => expect(ruta()).toBe('/restablecer?x=1'))
  })

  test('unirse no redirige a otra web', async () => {
    fake.current!.state.session = fakeSession()
    fake.current!.state.profile = fakeProfile()
    renderAt(`/unirse?volver=${encodeURIComponent('//otra.invalid')}`)
    await atHomeAs('Yo')
    expect(ruta()).toBe('/')
  })

  test('sin sesión, unirse lleva a entrar sin perder el destino', async () => {
    renderAt(`/unirse?volver=${encodeURIComponent(destino)}`)
    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument()
    expect(ruta()).toBe(`/login?volver=${encodeURIComponent(destino)}`)
  })
})

describe('con el código de una pared', () => {
  const cartel = '/rocodromo?codigo=654321', volver = encodeURIComponent(cartel)
  /** Con «Pedir código» quitado se puede abrir la cuenta gratuita */
  const free = () => fake.current!.client.rpc.mockImplementation(async (name: string) => ({ data: name === 'code_required' ? false : null, error: null }))

  test('escanear el cartel sin cuenta avisa de que hace falta la gratuita, sin perder el código', async () => {
    renderAt(cartel)
    expect(await screen.findByRole('dialog', { name: 'Te falta la cuenta' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Crear cuenta gratis' })).toHaveAttribute('href', `/login?crear=1&volver=${volver}`)
  })

  test('al crear la cuenta gratuita no se pregunta por otro código', async () => {
    free()
    renderAt(`/login?crear=1&volver=${volver}`)
    expect(await screen.findByLabelText('Tu nombre')).toBeInTheDocument()
    expect(screen.queryByLabelText('Código de invitación')).not.toBeInTheDocument()
    expect(screen.getByText('Paso 1 de 2 · Tus datos')).toBeInTheDocument()
  })

  test('si hace falta invitación, dice que es otro código', async () => {
    fake.current!.client.rpc.mockResolvedValue({ data: true, error: null })
    renderAt(`/login?crear=1&volver=${volver}`)
    expect(await screen.findByLabelText('Código de invitación')).toBeInTheDocument()
    expect(screen.getByText(/No es el de la pared, que ya está guardado/)).toBeInTheDocument()
  })

  test('con sesión de Google y sin perfil, termina el alta sin preguntar por otro código y conserva el de la pared', async () => {
    fake.current!.state.session = fakeSession()
    free()
    renderAt(cartel)
    expect(await screen.findByRole('heading', { name: 'Tu cuenta' })).toBeInTheDocument()
    expect(ruta()).toBe(`/unirse?volver=${volver}`)
    await waitFor(() => expect(screen.queryByLabelText('Código de invitación')).not.toBeInTheDocument())
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeInTheDocument()
  })
})

test('un enlace directo a una página de miembros no acaba en la portada', async () => {
  fake.current!.state.session = fakeSession()
  const replies: ((v: unknown) => void)[] = []
  fake.current!.maybeSingle.mockImplementation(() => new Promise((r) => replies.push(r as (v: unknown) => void)) as never)
  renderAt('/perfil')
  // Supabase avisa también de la sesión inicial: dos lecturas del perfil a la vez, y solo vale la última
  act(() => fake.current!.emitAuth('INITIAL_SESSION', fakeSession()))
  await waitFor(() => expect(replies).toHaveLength(2))
  await act(async () => replies[0]!({ data: fakeProfile(), error: null }))
  expect(ruta()).toBe('/perfil')
  await act(async () => replies[1]!({ data: fakeProfile(), error: null }))
  expect(ruta()).toBe('/perfil')
})

describe('invitación para llevar un rocódromo', () => {
  const TOKEN = 'a'.repeat(64)
  const LINK = `/llevar-rocodromo#${TOKEN}`
  const session = (meta: object = {}) => { const s = fakeSession(); return { ...s, user: { ...s.user, user_metadata: meta } } as typeof s }
  const accept = (result: { data: unknown; error: null | { code?: string; message: string } }, needsCode = false) => fake.current!.client.rpc.mockImplementation(async (fn: string) =>
    fn === 'accept_site_invite' ? result : { data: fn === 'code_required' ? needsCode : null, error: null })

  test('sin cuenta, ofrece crearla o entrar, y quita el enlace de la dirección', async () => {
    renderAt(LINK)
    expect(await screen.findByRole('heading', { name: 'Vas a llevar un rocódromo' })).toBeInTheDocument()
    expect(ruta()).toBe('/llevar-rocodromo')
    expect(screen.getByRole('link', { name: 'Crear mi cuenta' })).toHaveAttribute('href', '/login?crear&volver=%2Fllevar-rocodromo')
    expect(screen.getByRole('link', { name: 'Ya tengo cuenta' })).toHaveAttribute('href', '/login?volver=%2Fllevar-rocodromo')
  })

  const signUp = () => fake.current!.client.auth.signUp.mockImplementation(async (a) => {
    const s = session((a as unknown as { options: { data: object } }).options.data)
    fake.current!.emitAuth('SIGNED_IN', s)
    return { data: { session: s }, error: null }
  })

  test('con «Pedir código» lo pide al crear la cuenta y llega puesto a la hora de aceptar', async () => {
    const user = userEvent.setup()
    signUp()
    accept({ data: { site: 's1', active: false }, error: null }, true)
    renderAt(LINK)
    expect(await screen.findByText(/hace falta el código de invitación/)).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Crear mi cuenta' }))
    await user.type(await screen.findByLabelText('Código de invitación'), '123456')
    await user.click(screen.getByRole('button', { name: 'Siguiente' }))
    await user.type(screen.getByLabelText('Tu nombre'), 'Olga')
    await user.type(screen.getByLabelText('Email'), 'olga@test.invalid')
    await user.click(screen.getByRole('button', { name: 'Siguiente' }))
    await user.type(screen.getByLabelText('Contraseña'), 'Secreta123!')
    await user.click(screen.getByRole('button', { name: 'Crear mi cuenta' }))
    expect(await screen.findByLabelText('Código de invitación')).toHaveValue('123456')
    await user.click(screen.getByRole('button', { name: 'Aceptar' }))
    expect(fake.current!.client.rpc).toHaveBeenCalledWith('accept_site_invite', { token: TOKEN, name: 'Olga', code: '123456' })
  })

  test('un código que no vale lo dice y conserva el enlace', async () => {
    const user = userEvent.setup()
    fake.current!.state.session = fakeSession()
    accept({ data: null, error: null }, true)
    renderAt(LINK)
    await user.type(await screen.findByLabelText('Tu nombre'), 'Olga')
    await user.type(await screen.findByLabelText('Código de invitación'), '000000')
    await user.click(screen.getByRole('button', { name: 'Aceptar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Código de invitación no válido')
    expect(localStorage.getItem('invitacion-rocodromo')).toBe(TOKEN)
  })

  test('sin «Pedir código» crea la cuenta sin él y vuelve para aceptar con su nombre puesto', async () => {
    const user = userEvent.setup()
    signUp()
    accept({ data: { site: 's1', active: false }, error: null })
    renderAt(LINK)
    await user.click(await screen.findByRole('link', { name: 'Crear mi cuenta' }))
    expect(screen.queryByLabelText('Código de invitación')).toBeNull()
    expect(screen.getByText('Paso 1 de 2 · Tus datos')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Tu nombre'), ' Olga ')
    await user.type(screen.getByLabelText('Email'), 'olga@test.invalid')
    await user.click(screen.getByRole('button', { name: 'Siguiente' }))
    await user.type(screen.getByLabelText('Contraseña'), 'Secreta123!')
    await user.click(screen.getByRole('button', { name: 'Crear mi cuenta' }))
    expect(await screen.findByLabelText('Tu nombre')).toHaveValue('Olga')
    expect(fake.current!.client.rpc).not.toHaveBeenCalledWith('open_account', expect.anything())
    await user.click(screen.getByRole('button', { name: 'Aceptar' }))
    expect(fake.current!.client.rpc).toHaveBeenCalledWith('accept_site_invite', { token: TOKEN, name: 'Olga' })
  })

  test('con cuenta dice con cuál y no acepta hasta tocar el botón', async () => {
    const user = userEvent.setup()
    fake.current!.state.session = fakeSession()
    fake.current!.state.profile = fakeProfile()
    accept({ data: { site: 's1', active: false }, error: null })
    renderAt(LINK)
    expect(await screen.findByText(/Quedará a nombre de/)).toHaveTextContent('Yo')
    expect(fake.current!.client.rpc).not.toHaveBeenCalledWith('accept_site_invite', expect.anything())
    await user.click(screen.getByRole('button', { name: 'Aceptar' }))
    await waitFor(() => expect(ruta()).toBe('/mi-rocodromo/s1'))
    expect(localStorage.getItem('invitacion-rocodromo')).toBeNull()
  })

  test('si no vale lo dice y no se queda atrapado', async () => {
    const user = userEvent.setup()
    fake.current!.state.session = fakeSession()
    accept({ data: null, error: { code: 'P0001', message: 'Este enlace ya no vale. Pide otro a quien te lo mandó' } })
    renderAt(LINK)
    await user.type(await screen.findByLabelText('Tu nombre'), 'Olga')
    await user.click(screen.getByRole('button', { name: 'Aceptar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Este enlace ya no vale')
    expect(localStorage.getItem('invitacion-rocodromo')).toBeNull()
    await user.click(screen.getByRole('link', { name: 'Ir a la app' }))
    expect(ruta()).not.toBe('/llevar-rocodromo')
  })

  test('sin conexión conserva el enlace para reintentar', async () => {
    const user = userEvent.setup()
    fake.current!.state.session = fakeSession()
    fake.current!.state.profile = fakeProfile()
    accept({ data: null, error: { message: 'Failed to fetch' } })
    renderAt(LINK)
    await user.click(await screen.findByRole('button', { name: 'Aceptar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo aceptar. Vuelve a intentarlo')
    expect(localStorage.getItem('invitacion-rocodromo')).toBe(TOKEN)
  })

  test('confirmó el correo y volvió por otro lado: se retoma en vez de pedirle un código', async () => {
    localStorage.setItem('invitacion-rocodromo', TOKEN)
    fake.current!.state.session = fakeSession()
    renderAt('/unirse')
    await waitFor(() => expect(ruta()).toBe('/llevar-rocodromo'))
  })

  test('el administrador que prueba su propio enlace no lo gasta', async () => {
    fake.current!.state.session = fakeSession()
    fake.current!.state.profile = fakeProfile({ is_admin: true })
    renderAt(LINK)
    expect(await screen.findByText(/Este enlace es para otra persona/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Aceptar' })).toBeNull()
  })

  test('un enlace cortado lo dice', async () => {
    renderAt('/llevar-rocodromo#abc')
    expect(await screen.findByText(/El enlace no está completo/)).toBeInTheDocument()
  })
})
