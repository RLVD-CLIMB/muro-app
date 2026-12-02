import { fireEvent, render, screen, within } from '@testing-library/react'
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
  updateNames: vi.fn(async (_id: string, _names: unknown) => {}),
  loadInviteCode: vi.fn(async () => 'ABC123'),
  rotateInviteCode: vi.fn(async () => 'NUEVO1'),
  listMyAscents: vi.fn(),
  listBadgeDefs: vi.fn(async () => [] as unknown[]),
  listClimbs: vi.fn(async () => [] as unknown[]),
  listMySets: vi.fn(async () => [] as string[]),
}))
const fake = vi.hoisted(() => ({ current: null as ReturnType<typeof createFakeSupabase> | null }))

vi.mock('../data/supabase.ts', () => ({
  get supabase() {
    return fake.current!.client
  },
}))
vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => m.auth }))
vi.mock('../data/profiles.ts', () => ({
  updateNames: m.updateNames, loadInviteCode: m.loadInviteCode, rotateInviteCode: m.rotateInviteCode,
}))
vi.mock('../data/ascents.ts', () => ({ listMyAscents: m.listMyAscents }))
vi.mock('../data/badges.ts', () => ({ listBadgeDefs: m.listBadgeDefs }))
vi.mock('../data/community.ts', () => ({ listClimbs: m.listClimbs, listMySets: m.listMySets }))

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
  m.updateNames.mockResolvedValue(undefined)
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
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument()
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
  test('guarda nombre, apellido y apodo sin espacios y refresca el perfil', async () => {
    const user = userEvent.setup()
    asMember()
    renderPage()
    const first = await screen.findByRole('textbox', { name: 'Nombre' })
    await user.clear(first)
    await user.type(first, '  Ana  ')
    await user.type(screen.getByRole('textbox', { name: 'Apellido' }), ' Lope ')
    await user.type(screen.getByRole('textbox', { name: 'Nombre de usuario' }), 'Nube')
    await user.click(screen.getByRole('button', { name: 'Guardar nombres' }))
    expect(m.updateNames).toHaveBeenCalledWith('u1', { first_name: 'Ana', last_name: 'Lope', nickname: 'Nube' })
    expect(m.auth.refreshProfile).toHaveBeenCalled()
  })

  test('con solo el apodo vale; sin nombre ni apodo no se guarda', async () => {
    const user = userEvent.setup()
    asMember()
    renderPage()
    const first = await screen.findByRole('textbox', { name: 'Nombre' })
    await user.clear(first)
    await user.click(screen.getByRole('button', { name: 'Guardar nombres' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Pon el nombre o el nombre de usuario')
    expect(m.updateNames).not.toHaveBeenCalled()
    await user.type(screen.getByRole('textbox', { name: 'Nombre de usuario' }), 'Nube')
    await user.click(screen.getByRole('button', { name: 'Guardar nombres' }))
    expect(m.updateNames).toHaveBeenCalledWith('u1', { first_name: '', last_name: '', nickname: 'Nube' })
  })

  test('más de 40 letras en un campo no se guarda', async () => {
    const user = userEvent.setup()
    asMember()
    renderPage()
    const first = await screen.findByRole('textbox', { name: 'Nombre' })
    await user.clear(first)
    await user.type(first, 'a'.repeat(41))
    await user.click(screen.getByRole('button', { name: 'Guardar nombres' }))
    expect(screen.getByRole('alert')).toHaveTextContent('como mucho 40 letras')
    expect(m.updateNames).not.toHaveBeenCalled()
  })

  test('arranca con lo que tiene el perfil: apodo y nombre separados', async () => {
    m.auth.profile = { id: 'u1', display_name: 'Nube', is_admin: false, first_name: 'Ana', last_name: 'Gil', nickname: 'Nube' } as never
    renderPage()
    expect(await screen.findByRole('textbox', { name: 'Nombre' })).toHaveValue('Ana')
    expect(screen.getByRole('textbox', { name: 'Apellido' })).toHaveValue('Gil')
    expect(screen.getByRole('textbox', { name: 'Nombre de usuario' })).toHaveValue('Nube')
  })
})

describe('contraseña', () => {
  test('si las dos no coinciden, no llama a updateUser', async () => {
    const user = userEvent.setup()
    asMember()
    renderPage()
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
    const field = await screen.findByLabelText('Contraseña actual')
    expect(field).toHaveAttribute('type', 'password')
    await user.click(screen.getByRole('button', { name: 'Ver contraseña actual' }))
    expect(field).toHaveAttribute('type', 'text')
    await user.click(screen.getByRole('button', { name: 'Ocultar contraseña actual' }))
    expect(field).toHaveAttribute('type', 'password')
  })

  test('quien entra solo con Google no tiene contraseña actual', async () => {
    asMember()
    withSession(['google'])
    renderPage()
    await screen.findByLabelText('Contraseña nueva')
    expect(screen.queryByLabelText('Contraseña actual')).not.toBeInTheDocument()
    expect(screen.getByText(/no tiene contraseña/)).toBeInTheDocument()
  })

  test('nombre y contraseña están en un solo apartado', async () => {
    asMember()
    renderPage()
    expect(await screen.findByText('Información del perfil')).toBeInTheDocument()
  })
})

describe('mis ascensiones', () => {
  const rows = [
    { id: 'a1', problemId: 'p1', problemName: 'Travesía', climbedOn: '2026-11-30', stars: 4, grade: 10, problemGrade: 10 },
    { id: 'a2', problemId: 'p2', problemName: 'Techo azul', climbedOn: '2026-10-05', stars: 2, grade: 6, problemGrade: 6 },
    { id: 'a3', problemId: 'p1', problemName: 'Travesía', climbedOn: '2026-09-01', stars: 3, grade: 10, problemGrade: 10 },
  ]

  test('una tabla con fecha, bloque, estrellas y grado, y enlaza al bloque', async () => {
    asMember()
    m.listMyAscents.mockResolvedValue(rows.slice(0, 1))
    renderPage()
    const table = await screen.findByRole('table', { name: 'Mis ascensiones' })
    expect(within(table).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Fecha', 'Bloque', 'Estrellas', 'Grado'])
    const cells = within(within(table).getAllByRole('row')[1]!).getAllByRole('cell')
    expect(cells.map((c) => c.textContent)).toEqual(['30/11/26', 'Travesía', '★ 4', '7A'])
    expect(within(table).getByRole('link', { name: 'Travesía' })).toHaveAttribute('href', '/bloques/p1')
    expect(m.listMyAscents).toHaveBeenCalledWith('u1')
  })

  test('el total sale de lo que se ve: ascensiones, bloques distintos y estrellas de media', async () => {
    asMember()
    m.listMyAscents.mockResolvedValue(rows)
    renderPage()
    const sum = await screen.findByLabelText('Total con los filtros puestos')
    expect(within(sum).getByText('Ascensiones').nextSibling).toHaveTextContent('3')
    expect(within(sum).getByText('Bloques distintos').nextSibling).toHaveTextContent('2')
    expect(within(sum).getByText('Estrellas de media').nextSibling).toHaveTextContent('★ 3.0')
  })

  test('filtrar por fechas y por grado cambia la tabla y el total; quitar filtros lo deja como estaba', async () => {
    const user = userEvent.setup()
    asMember()
    m.listMyAscents.mockResolvedValue(rows)
    renderPage()
    const table = await screen.findByRole('table', { name: 'Mis ascensiones' })
    expect(within(table).getAllByRole('row')).toHaveLength(4)
    await user.type(screen.getByLabelText('Desde'), '2026-10-01')
    expect(within(screen.getByRole('table', { name: 'Mis ascensiones' })).getAllByRole('row')).toHaveLength(3)
    fireEvent.change(screen.getByRole('slider', { name: 'Grado máximo' }), { target: { value: '8' } })
    expect(within(screen.getByRole('table', { name: 'Mis ascensiones' })).getAllByRole('row')).toHaveLength(2)
    const sum = screen.getByLabelText('Total con los filtros puestos')
    expect(within(sum).getByText('Ascensiones').nextSibling).toHaveTextContent('1')
    await user.click(screen.getByRole('button', { name: 'Quitar filtros' }))
    expect(within(screen.getByRole('table', { name: 'Mis ascensiones' })).getAllByRole('row')).toHaveLength(4)
  })

  test('un rango de fechas al revés (desde después de hasta) no rompe: lo dice y se puede quitar', async () => {
    const user = userEvent.setup()
    asMember()
    m.listMyAscents.mockResolvedValue(rows)
    renderPage()
    await screen.findByRole('table', { name: 'Mis ascensiones' })
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-12-31' } })
    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '2026-01-01' } })
    expect(screen.getByText('Ninguna ascensión con esos filtros')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Quitar filtros' }))
    expect(screen.getByRole('table', { name: 'Mis ascensiones' })).toBeInTheDocument()
  })

  test('sin resultados con los filtros lo dice, y sin ascensiones también', async () => {
    const user = userEvent.setup()
    asMember()
    m.listMyAscents.mockResolvedValue(rows)
    renderPage()
    await screen.findByRole('table', { name: 'Mis ascensiones' })
    await user.type(screen.getByLabelText('Desde'), '2027-01-01')
    expect(screen.getByText('Ninguna ascensión con esos filtros')).toBeInTheDocument()
    expect(screen.getByLabelText('Total con los filtros puestos')).toHaveTextContent('Estrellas de media–')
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

test('sin insignias guardadas salen las cuatro de la maqueta; con ellas, las guardadas', async () => {
  asMember()
  const mine = [{ userId: 'u1', name: 'Ana', hidden: false, problemId: 'p', climbedOn: '2026-03-01', createdAt: '2026-03-01T10:00:00Z', grade: 12, setterId: 's', noSharing: false }]
  m.listMyAscents.mockResolvedValue([{ id: 'a', problemId: 'p', problemName: 'Uno', climbedOn: '2026-03-01', stars: 3, grade: 12, problemGrade: 12 }])
  m.listClimbs.mockResolvedValue(mine)
  const { unmount } = renderPage()
  const section = await screen.findByRole('region', { name: 'Insignias' })
  const names = () => within(section).getAllByRole('listitem').map((li) => li.textContent)
  await vi.waitFor(() => expect(names()[3]).toContain('Primer 7B (conseguida)'))
  expect(names()).toHaveLength(4)
  expect(names()[0]).toContain('10 en un mes')
  unmount()
  m.listBadgeDefs.mockResolvedValue([{ id: 'x', icon: '💪', kind: 'bloques', target: 1, name: 'Primer bloque' }])
  renderPage()
  const again = await screen.findByRole('region', { name: 'Insignias' })
  await vi.waitFor(() => expect(within(again).getAllByRole('listitem')).toHaveLength(1))
  expect(within(again).getByRole('listitem')).toHaveTextContent('Primer bloque (conseguida)')
})
