import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { createFakeSupabase, fakeProfile, fakeSession } from '../test/fakeSupabase.ts'

const fake = vi.hoisted(() => ({ current: null as ReturnType<typeof createFakeSupabase> | null }))
vi.mock('../data/supabase.ts', () => ({
  get supabase() {
    return fake.current!.client
  },
}))

// Importar después del mock
const { AuthProvider } = await import('./AuthProvider.tsx')
const { AppRoutes } = await import('../routes.tsx')

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  fake.current = createFakeSupabase()
})

describe('qué pantalla ve cada uno', () => {
  test('sin sesión, va a la pantalla de entrar', async () => {
    renderAt('/')
    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument()
  })

  test('con sesión pero sin unirse, va a unirse al grupo', async () => {
    fake.current!.state.session = fakeSession()
    renderAt('/')
    expect(await screen.findByRole('heading', { name: 'Unirse al grupo' })).toBeInTheDocument()
  })

  test('miembro del grupo, ve la pantalla principal', async () => {
    fake.current!.state.session = fakeSession()
    fake.current!.state.profile = fakeProfile()
    renderAt('/')
    expect(await screen.findByText('Hola, Yo')).toBeInTheDocument()
  })

  test('con sesión, /login lleva a la principal', async () => {
    fake.current!.state.session = fakeSession()
    fake.current!.state.profile = fakeProfile()
    renderAt('/login')
    expect(await screen.findByText('Hola, Yo')).toBeInTheDocument()
  })

  test('la zona de admin no se abre a un miembro normal', async () => {
    fake.current!.state.session = fakeSession()
    fake.current!.state.profile = fakeProfile({ is_admin: false })
    renderAt('/admin')
    expect(await screen.findByText('Hola, Yo')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Administración' })).not.toBeInTheDocument()
  })

  test('el admin entra en la zona de admin', async () => {
    fake.current!.state.session = fakeSession()
    fake.current!.state.profile = fakeProfile({ is_admin: true })
    renderAt('/admin')
    expect(await screen.findByRole('heading', { name: 'Administración' })).toBeInTheDocument()
  })

  test('cerrar sesión vuelve a la pantalla de entrar', async () => {
    fake.current!.state.session = fakeSession()
    fake.current!.state.profile = fakeProfile()
    renderAt('/')
    await userEvent.click(await screen.findByRole('button', { name: 'Cerrar sesión' }))
    expect(fake.current!.client.auth.signOut).toHaveBeenCalled()
    fake.current!.emitAuth('SIGNED_OUT', null)
    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument()
  })
})

describe('entrar con el código del email', () => {
  test('pide el código y entra con él', async () => {
    const user = userEvent.setup()
    renderAt('/login')
    await user.type(await screen.findByLabelText('Email'), 'ana@test.invalid')
    await user.click(screen.getByRole('button', { name: 'Enviarme código' }))
    expect(fake.current!.client.auth.signInWithOtp).toHaveBeenCalledWith({
      email: 'ana@test.invalid',
      options: { shouldCreateUser: true },
    })

    await user.type(await screen.findByLabelText('Código del email'), '123456')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(fake.current!.client.auth.verifyOtp).toHaveBeenCalledWith({
      email: 'ana@test.invalid',
      token: '123456',
      type: 'email',
    })
  })

  test('tras entrar, sin perfil, pasa a unirse al grupo', async () => {
    const user = userEvent.setup()
    fake.current!.client.auth.verifyOtp.mockImplementation(async () => {
      fake.current!.emitAuth('SIGNED_IN', fakeSession())
      return { data: {}, error: null }
    })
    renderAt('/login')
    await user.type(await screen.findByLabelText('Email'), 'ana@test.invalid')
    await user.click(screen.getByRole('button', { name: 'Enviarme código' }))
    await user.type(await screen.findByLabelText('Código del email'), '123456')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByRole('heading', { name: 'Unirse al grupo' })).toBeInTheDocument()
  })

  test('un código incorrecto muestra un aviso', async () => {
    const user = userEvent.setup()
    fake.current!.client.auth.verifyOtp.mockResolvedValue({ data: {}, error: { message: 'Token has expired or is invalid' } })
    renderAt('/login')
    await user.type(await screen.findByLabelText('Email'), 'ana@test.invalid')
    await user.click(screen.getByRole('button', { name: 'Enviarme código' }))
    await user.type(await screen.findByLabelText('Código del email'), '000000')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Código incorrecto o caducado')
  })

  test('si no se puede enviar el email, lo dice', async () => {
    const user = userEvent.setup()
    fake.current!.client.auth.signInWithOtp.mockResolvedValue({ data: {}, error: { message: 'rate limit' } })
    renderAt('/login')
    await user.type(await screen.findByLabelText('Email'), 'ana@test.invalid')
    await user.click(screen.getByRole('button', { name: 'Enviarme código' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo enviar el código')
    expect(screen.queryByLabelText('Código del email')).not.toBeInTheDocument()
  })

  test('se puede volver a cambiar el email', async () => {
    const user = userEvent.setup()
    renderAt('/login')
    await user.type(await screen.findByLabelText('Email'), 'ana@test.invalid')
    await user.click(screen.getByRole('button', { name: 'Enviarme código' }))
    await user.click(await screen.findByRole('button', { name: 'Cambiar email' }))
    expect(screen.getByLabelText('Email')).toHaveValue('ana@test.invalid')
  })

  test('sin email no envía nada', async () => {
    const user = userEvent.setup()
    renderAt('/login')
    await user.click(await screen.findByRole('button', { name: 'Enviarme código' }))
    expect(fake.current!.client.auth.signInWithOtp).not.toHaveBeenCalled()
  })
})

describe('unirse al grupo', () => {
  beforeEach(() => {
    fake.current!.state.session = fakeSession()
  })

  test('un código erróneo muestra un aviso', async () => {
    const user = userEvent.setup()
    fake.current!.client.rpc.mockResolvedValue({ data: null, error: { message: 'Código de invitación no válido' } })
    renderAt('/unirse')
    await user.type(await screen.findByLabelText('Código de invitación'), 'MALO')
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
    await user.type(await screen.findByLabelText('Código de invitación'), 'abc123')
    await user.type(screen.getByLabelText('Tu nombre'), ' Ana ')
    await user.click(screen.getByRole('button', { name: 'Unirme' }))
    expect(fake.current!.client.rpc).toHaveBeenCalledWith('join_group', { code: 'abc123', name: 'Ana' })
    await waitFor(() => expect(screen.getByText('Hola, Ana')).toBeInTheDocument())
  })

  test('quien ya es miembro no ve la pantalla de unirse', async () => {
    fake.current!.state.profile = fakeProfile()
    renderAt('/unirse')
    expect(await screen.findByText('Hola, Yo')).toBeInTheDocument()
  })
})
