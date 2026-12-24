import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { createFakeSupabase } from '../test/fakeSupabase.ts'

const m = vi.hoisted(() => ({
  auth: { profile: null as null | { id: string; display_name: string; is_admin: boolean }, session: null as null | object, refreshProfile: vi.fn(async () => {}) },
  updateNames: vi.fn(async (_id: string, _names: unknown) => {}),
  deleteMyAccount: vi.fn(async (_id: string) => {}),
}))
const fake = vi.hoisted(() => ({ current: null as ReturnType<typeof createFakeSupabase> | null }))
vi.mock('../data/supabase.ts', () => ({ get supabase() { return fake.current!.client } }))
vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => m.auth }))
vi.mock('../data/profiles.ts', () => ({ updateNames: m.updateNames, deleteMyAccount: m.deleteMyAccount }))
vi.mock('../data/subscriptions.ts', () => ({ getPlans: vi.fn(async () => ['basica']) }))

const { AccountPage } = await import('./AccountPage.tsx')
const renderPage = () => render(<MemoryRouter><AccountPage /></MemoryRouter>)
const asMember = () => { m.auth.profile = { id: 'u1', display_name: 'Ana', is_admin: false } }
/** Pinta la pantalla y abre la hoja de una fila */
async function abrir(user: ReturnType<typeof userEvent.setup>, row: RegExp) {
  await user.click(screen.getByRole('button', { name: row }))
}

beforeEach(() => {
  vi.clearAllMocks()
  fake.current = createFakeSupabase()
  m.auth.profile = null
  m.auth.session = null
  fake.current.client.auth.updateUser.mockResolvedValue({ data: {}, error: null })
})
afterEach(() => vi.restoreAllMocks())

test('de entrada no sale ningún campo; la suscripción se ve arriba y dice qué incluye', async () => {
  const user = userEvent.setup()
  asMember()
  renderPage()
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  expect(await screen.findByRole('button', { name: /Tu suscripción\s*Básica/ })).toBeInTheDocument()
  await abrir(user, /Tu suscripción/)
  const hoja = screen.getByRole('dialog', { name: 'Tu suscripción' })
  expect(within(hoja).getByText('Entrenamiento').closest('li')).toHaveTextContent('no incluida')
  expect(within(hoja).getByText('Cuenta gratuita').closest('li')).toHaveTextContent('Entrar en las paredes con su código y apuntar')
})

describe('borrar mi cuenta', () => {
  test('pide escribir BORRAR, la borra y cierra la sesión', async () => {
    const user = userEvent.setup()
    const signOut = vi.fn(async () => {})
    asMember()
    Object.assign(m.auth, { signOut })
    renderPage()
    await abrir(user, /Borrar mi cuenta/)
    const hoja = screen.getByRole('dialog', { name: '¿Borrar tu cuenta?' })
    const boton = within(hoja).getByRole('button', { name: 'Borrar mi cuenta' })
    expect(boton).toBeDisabled()
    await user.type(within(hoja).getByRole('textbox'), 'borrar')
    await user.click(boton)
    expect(m.deleteMyAccount).toHaveBeenCalledWith('u1')
    expect(signOut).toHaveBeenCalled()
  })

  test('si falla, lo dice y no cierra la sesión', async () => {
    const user = userEvent.setup()
    const signOut = vi.fn(async () => {})
    asMember()
    Object.assign(m.auth, { signOut })
    m.deleteMyAccount.mockRejectedValueOnce(new Error('No se pudo borrar la cuenta. Inténtalo de nuevo.'))
    renderPage()
    await abrir(user, /Borrar mi cuenta/)
    await user.type(screen.getByRole('textbox'), 'BORRAR')
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Borrar mi cuenta' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo borrar')
    expect(signOut).not.toHaveBeenCalled()
  })

  test('un administrador no la puede borrar', () => {
    m.auth.profile = { id: 'u1', display_name: 'Ana', is_admin: true }
    renderPage()
    expect(screen.queryByRole('button', { name: /Borrar mi cuenta/ })).toBeNull()
  })
})

describe('nombre', () => {
  test('nombre y apellido en una hoja: se guardan sin espacios, sin tocar el apodo', async () => {
    const user = userEvent.setup()
    m.auth.profile = { id: 'u1', display_name: 'Nube', is_admin: false, first_name: 'Ana', last_name: '', nickname: 'Nube' } as never
    renderPage()
    await abrir(user, /^Nombre/)
    expect(screen.queryByRole('textbox', { name: 'Nombre de usuario' })).not.toBeInTheDocument()
    await user.type(screen.getByRole('textbox', { name: 'Apellido' }), ' Lope ')
    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(m.updateNames).toHaveBeenCalledWith('u1', { first_name: 'Ana', last_name: 'Lope', nickname: 'Nube' })
    expect(m.auth.refreshProfile).toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  test('sin nombre ni apodo no se guarda', async () => {
    const user = userEvent.setup()
    asMember()
    renderPage()
    await abrir(user, /^Nombre/)
    await user.clear(screen.getByRole('textbox', { name: 'Nombre' }))
    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Pon el nombre o el nombre de usuario')
    expect(m.updateNames).not.toHaveBeenCalled()
  })

  test('más de 40 letras en el apodo no se guarda', async () => {
    const user = userEvent.setup()
    asMember()
    renderPage()
    await abrir(user, /^Usuario/)
    await user.type(screen.getByRole('textbox', { name: 'Nombre de usuario' }), 'a'.repeat(41))
    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(screen.getByRole('alert')).toHaveTextContent('como mucho 40 letras')
    expect(m.updateNames).not.toHaveBeenCalled()
  })
})

describe('contraseña', () => {
  test('si las dos no coinciden, no llama a updateUser', async () => {
    const user = userEvent.setup()
    asMember()
    renderPage()
    await abrir(user, /^Contraseña/)
    await user.type(await screen.findByLabelText('Contraseña nueva'), 'Nueva12345!')
    await user.type(screen.getByLabelText('Repite la contraseña'), 'nueva12346')
    await user.click(screen.getByRole('button', { name: 'Cambiar contraseña' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Las contraseñas no coinciden')
    expect(fake.current!.client.auth.updateUser).not.toHaveBeenCalled()
  })

  test('menos de 8 caracteres no se guarda', async () => {
    const user = userEvent.setup()
    asMember()
    renderPage()
    await abrir(user, /^Contraseña/)
    await user.type(await screen.findByLabelText('Contraseña nueva'), 'corta')
    await user.type(screen.getByLabelText('Repite la contraseña'), 'corta')
    await user.click(screen.getByRole('button', { name: 'Cambiar contraseña' }))
    expect(screen.getByRole('alert')).toHaveTextContent('8 caracteres como mínimo')
    expect(fake.current!.client.auth.updateUser).not.toHaveBeenCalled()
  })

  test('iguales y válidas: llama a updateUser y lo confirma', async () => {
    const user = userEvent.setup()
    asMember()
    renderPage()
    await abrir(user, /^Contraseña/)
    await user.type(await screen.findByLabelText('Contraseña nueva'), 'Nueva12345!')
    await user.type(screen.getByLabelText('Repite la contraseña'), 'Nueva12345!')
    await user.click(screen.getByRole('button', { name: 'Cambiar contraseña' }))
    expect(fake.current!.client.auth.updateUser).toHaveBeenCalledWith({ password: 'Nueva12345!' })
    expect(await screen.findByText('Contraseña cambiada')).toBeInTheDocument()
  })
})

describe('contraseña actual y datos de acceso', () => {
  const withSession = (providers: string[]) => {
    m.auth.session = { user: { email: 'ana@test.invalid', app_metadata: { providers } } }
  }
  afterEach(() => { m.auth.session = null })

  test('enseña con qué email entra y de qué manera', async () => {
    asMember()
    withSession(['email', 'google'])
    renderPage()
    expect(await screen.findByText('ana@test.invalid')).toBeInTheDocument()
    expect(screen.getByText(/Entras con email y contraseña y Google/)).toBeInTheDocument()
  })

  test('hay que escribir la contraseña actual', async () => {
    const user = userEvent.setup()
    asMember()
    withSession(['email'])
    renderPage()
    await abrir(user, /^Contraseña/)
    await user.type(await screen.findByLabelText('Contraseña nueva'), 'Nueva12345!')
    await user.type(screen.getByLabelText('Repite la contraseña'), 'Nueva12345!')
    await user.click(screen.getByRole('button', { name: 'Cambiar contraseña' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Escribe tu contraseña actual')
    expect(fake.current!.client.auth.updateUser).not.toHaveBeenCalled()
  })

  test('con la actual equivocada no cambia nada', async () => {
    const user = userEvent.setup()
    asMember()
    withSession(['email'])
    fake.current!.client.auth.signInWithPassword.mockResolvedValue({ data: {}, error: { message: 'Invalid login credentials' } })
    renderPage()
    await abrir(user, /^Contraseña/)
    await user.type(await screen.findByLabelText('Contraseña actual'), 'Mala1234!')
    await user.type(screen.getByLabelText('Contraseña nueva'), 'Nueva12345!')
    await user.type(screen.getByLabelText('Repite la contraseña'), 'Nueva12345!')
    await user.click(screen.getByRole('button', { name: 'Cambiar contraseña' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('La contraseña actual no es correcta')
    expect(fake.current!.client.auth.updateUser).not.toHaveBeenCalled()
  })

  test('con la actual correcta, cambia la contraseña', async () => {
    const user = userEvent.setup()
    asMember()
    withSession(['email'])
    renderPage()
    await abrir(user, /^Contraseña/)
    await user.type(await screen.findByLabelText('Contraseña actual'), 'Vieja1234!')
    await user.type(screen.getByLabelText('Contraseña nueva'), 'Nueva12345!')
    await user.type(screen.getByLabelText('Repite la contraseña'), 'Nueva12345!')
    await user.click(screen.getByRole('button', { name: 'Cambiar contraseña' }))
    expect(fake.current!.client.auth.signInWithPassword).toHaveBeenCalledWith({ email: 'ana@test.invalid', password: 'Vieja1234!' })
    expect(fake.current!.client.auth.updateUser).toHaveBeenCalledWith({ password: 'Nueva12345!' })
  })

  test('la contraseña está oculta y un botón la enseña', async () => {
    const user = userEvent.setup()
    asMember()
    withSession(['email'])
    renderPage()
    await abrir(user, /^Contraseña/)
    const field = await screen.findByLabelText('Contraseña actual')
    expect(field).toHaveAttribute('type', 'password')
    await user.click(screen.getByRole('button', { name: 'Ver contraseña actual' }))
    expect(field).toHaveAttribute('type', 'text')
    await user.click(screen.getByRole('button', { name: 'Ocultar contraseña actual' }))
    expect(field).toHaveAttribute('type', 'password')
  })

  test('quien entra solo con Google no tiene contraseña actual', async () => {
    const user = userEvent.setup()
    asMember()
    withSession(['google'])
    renderPage()
    await abrir(user, /^Contraseña/)
    await screen.findByLabelText('Contraseña nueva')
    expect(screen.queryByLabelText('Contraseña actual')).not.toBeInTheDocument()
    expect(screen.getByText(/no tiene contraseña/)).toBeInTheDocument()
  })

})
