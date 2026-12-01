import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { createFakeSupabase } from '../test/fakeSupabase.ts'

const m = vi.hoisted(() => ({
  auth: {
    profile: null as null | { id: string; display_name: string; is_admin: boolean },
    session: null as null | object,
    loading: false,
    refreshProfile: vi.fn(async () => {}),
    signOut: vi.fn(async () => {}),
  },
  updateDisplayName: vi.fn(async (_id: string, _name: string) => {}),
  loadInviteCode: vi.fn(async () => 'ABC123'),
  rotateInviteCode: vi.fn(async () => 'NUEVO1'),
  listMyAscents: vi.fn(),
}))
const fake = vi.hoisted(() => ({ current: null as ReturnType<typeof createFakeSupabase> | null }))

vi.mock('../data/supabase.ts', () => ({
  get supabase() {
    return fake.current!.client
  },
}))
vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => m.auth }))
vi.mock('../data/profiles.ts', () => ({
  updateDisplayName: m.updateDisplayName, loadInviteCode: m.loadInviteCode, rotateInviteCode: m.rotateInviteCode,
}))
vi.mock('../data/ascents.ts', () => ({ listMyAscents: m.listMyAscents }))

const { ProfilePage } = await import('./ProfilePage.tsx')

function Where() {
  const loc = useLocation()
  return <output data-testid="ruta">{loc.pathname}</output>
}
function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/perfil']}>
      <Routes>
        <Route path="/perfil" element={<ProfilePage />} />
        <Route path="/" element={<p>Pantalla principal</p>} />
      </Routes>
      <Where />
    </MemoryRouter>,
  )
}

const asAdmin = () => { m.auth.profile = { id: 'u1', display_name: 'Ana', is_admin: true } }
const asMember = () => { m.auth.profile = { id: 'u1', display_name: 'Ana', is_admin: false } }

beforeEach(() => {
  vi.clearAllMocks()
  fake.current = createFakeSupabase()
  m.auth.profile = null
  m.auth.refreshProfile.mockResolvedValue(undefined)
  m.updateDisplayName.mockResolvedValue(undefined)
  m.loadInviteCode.mockResolvedValue('ABC123')
  m.rotateInviteCode.mockResolvedValue('NUEVO1')
  m.listMyAscents.mockResolvedValue([])
  fake.current.client.auth.updateUser.mockResolvedValue({ data: {}, error: null })
})
afterEach(() => vi.restoreAllMocks())

describe('código de invitación', () => {
  test('un miembro no ve el código ni sus botones, y no lo pide a la base', async () => {
    asMember()
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Perfil' })).toBeInTheDocument()
    expect(screen.queryByText(/código de invitación/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Copiar' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cambiar código' })).not.toBeInTheDocument()
    expect(screen.queryByText('ABC123')).not.toBeInTheDocument()
    expect(m.loadInviteCode).not.toHaveBeenCalled()
  })

  test('el admin ve el código y puede copiarlo', async () => {
    const user = userEvent.setup()
    const writeText = vi.fn(async (_t: string) => {})
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    asAdmin()
    renderPage()
    expect(await screen.findByText('ABC123')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Copiar' }))
    expect(writeText).toHaveBeenCalledWith('ABC123')
  })

  test('cambiar el código pide confirmación y muestra el nuevo', async () => {
    const user = userEvent.setup()
    asAdmin()
    vi.spyOn(window, 'confirm').mockReturnValueOnce(false)
    renderPage()
    await screen.findByText('ABC123')
    await user.click(screen.getByRole('button', { name: 'Cambiar código' }))
    expect(m.rotateInviteCode).not.toHaveBeenCalled()
    vi.mocked(window.confirm).mockReturnValueOnce(true)
    await user.click(screen.getByRole('button', { name: 'Cambiar código' }))
    expect(m.rotateInviteCode).toHaveBeenCalledTimes(1)
    expect(await screen.findByText('NUEVO1')).toBeInTheDocument()
    expect(screen.queryByText('ABC123')).not.toBeInTheDocument()
  })
})

describe('nombre', () => {
  test('guarda el nombre sin espacios y refresca el perfil para que la cabecera lo muestre', async () => {
    const user = userEvent.setup()
    asMember()
    renderPage()
    const input = await screen.findByRole('textbox', { name: 'Nombre' })
    await user.clear(input)
    await user.type(input, '  Ana Lope  ')
    await user.click(screen.getByRole('button', { name: 'Guardar nombre' }))
    expect(m.updateDisplayName).toHaveBeenCalledWith('u1', 'Ana Lope')
    expect(m.auth.refreshProfile).toHaveBeenCalled()
  })

  test('un nombre vacío o de más de 40 letras no se guarda', async () => {
    const user = userEvent.setup()
    asMember()
    renderPage()
    const input = await screen.findByRole('textbox', { name: 'Nombre' })
    await user.clear(input)
    await user.click(screen.getByRole('button', { name: 'Guardar nombre' }))
    expect(screen.getByRole('alert')).toHaveTextContent('entre 1 y 40 letras')
    await user.type(input, 'a'.repeat(41))
    await user.click(screen.getByRole('button', { name: 'Guardar nombre' }))
    expect(m.updateDisplayName).not.toHaveBeenCalled()
  })
})

describe('contraseña', () => {
  test('si las dos no coinciden, no llama a updateUser', async () => {
    const user = userEvent.setup()
    asMember()
    renderPage()
    await user.type(await screen.findByLabelText('Contraseña nueva'), 'nueva12345')
    await user.type(screen.getByLabelText('Repite la contraseña'), 'nueva12346')
    await user.click(screen.getByRole('button', { name: 'Cambiar contraseña' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Las contraseñas no coinciden')
    expect(fake.current!.client.auth.updateUser).not.toHaveBeenCalled()
  })

  test('menos de 8 caracteres no se guarda', async () => {
    const user = userEvent.setup()
    asMember()
    renderPage()
    await user.type(await screen.findByLabelText('Contraseña nueva'), 'corta')
    await user.type(screen.getByLabelText('Repite la contraseña'), 'corta')
    await user.click(screen.getByRole('button', { name: 'Cambiar contraseña' }))
    expect(screen.getByRole('alert')).toHaveTextContent('al menos 8 caracteres')
    expect(fake.current!.client.auth.updateUser).not.toHaveBeenCalled()
  })

  test('iguales y válidas: llama a updateUser y lo confirma', async () => {
    const user = userEvent.setup()
    asMember()
    renderPage()
    await user.type(await screen.findByLabelText('Contraseña nueva'), 'nueva12345')
    await user.type(screen.getByLabelText('Repite la contraseña'), 'nueva12345')
    await user.click(screen.getByRole('button', { name: 'Cambiar contraseña' }))
    expect(fake.current!.client.auth.updateUser).toHaveBeenCalledWith({ password: 'nueva12345' })
    expect(await screen.findByText('Contraseña cambiada')).toBeInTheDocument()
  })
})

describe('mis ascensiones', () => {
  test('lista el bloque, la fecha, las estrellas y el grado propuesto, y enlaza al bloque', async () => {
    asMember()
    m.listMyAscents.mockResolvedValue([
      { id: 'a1', problemId: 'p1', problemName: 'Travesía', climbedOn: '2026-11-30', stars: 4, grade: 10, problemGrade: 10 },
    ])
    renderPage()
    const link = await screen.findByRole('link', { name: /Travesía/ })
    expect(link).toHaveAttribute('href', '/bloques/p1')
    expect(within(link).getByText(/30\/11\/2026/)).toBeInTheDocument()
    expect(within(link).getByText(/★ 4/)).toBeInTheDocument()
    expect(within(link).getByText(/7A/)).toBeInTheDocument()
    expect(m.listMyAscents).toHaveBeenCalledWith('u1')
  })

  test('sin ascensiones lo dice', async () => {
    asMember()
    renderPage()
    expect(await screen.findByText('Aún no has apuntado ninguna ascensión')).toBeInTheDocument()
  })
})

test('cerrar sesión cierra la sesión y lleva a la principal', async () => {
  const user = userEvent.setup()
  asMember()
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Cerrar sesión' }))
  expect(m.auth.signOut).toHaveBeenCalled()
  expect(await screen.findByText('Pantalla principal')).toBeInTheDocument()
})

test('en «Mis ascensiones» el nombre del bloque y la fecha van en líneas separadas', async () => {
  asMember()
  m.listMyAscents.mockResolvedValue([
    { id: 'x1', problemId: 'a', problemName: 'Techo azul', climbedOn: '2026-11-30', stars: 2, grade: 6, problemGrade: 6 },
  ])
  renderPage()
  const link = await screen.findByRole('link', { name: /Techo azul/ })
  // .problem-item es una rejilla: solo sus hijos directos ocupan una línea cada uno
  expect(link).toHaveClass('problem-item')
  expect(within(link).getByText('Techo azul').parentElement).toBe(link)
  expect(within(link).getByText(/30\/11\/2026/).parentElement).toBe(link)
})
