import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { createFakeSupabase } from '../test/fakeSupabase.ts'

const m = vi.hoisted(() => ({
  auth: {
    profile: null as null | { id: string; display_name: string; is_admin: boolean; guides_seen?: string[] },
    session: null as null | object,
    loading: false,
    refreshProfile: vi.fn(async () => {}),
    signOut: vi.fn(async () => {}),
  },
  loadInviteCode: vi.fn(async () => 'ABC123'),
  rotateInviteCode: vi.fn(async () => 'NUEVO1'),
  listMyAscents: vi.fn(),
  listBadgeDefs: vi.fn(async () => [] as unknown[]),
  listClimbs: vi.fn(async () => [] as unknown[]),
  listMySets: vi.fn(async () => [] as string[]),
  savePreferences: vi.fn(async (_id: string, _patch: unknown) => {}),
}))
const fake = vi.hoisted(() => ({ current: null as ReturnType<typeof createFakeSupabase> | null }))

vi.mock('../data/supabase.ts', () => ({
  get supabase() {
    return fake.current!.supabase
  },
}))
vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => m.auth }))
const basic = vi.hoisted(() => ({ value: true }))
vi.mock('../auth/useBasic.ts', () => ({ useBasic: () => basic.value }))
vi.mock('../data/profiles.ts', () => ({
  loadInviteCode: m.loadInviteCode, rotateInviteCode: m.rotateInviteCode,
}))
vi.mock('../data/ascents.ts', () => ({ listMyAscents: m.listMyAscents }))
vi.mock('../data/badges.ts', () => ({ listBadgeDefs: m.listBadgeDefs }))
vi.mock('../data/community.ts', () => ({ listClimbs: m.listClimbs, listMySets: m.listMySets, savePreferences: m.savePreferences }))
const restartGuide = vi.hoisted(() => vi.fn(async (_id: string) => {}))
vi.mock('../data/guide.ts', async (original) => ({ ...(await original<object>()), restartGuide }))
const listMySites = vi.hoisted(() => vi.fn(async () => [] as unknown[]))
vi.mock('../data/siteAdmin.ts', () => ({ listMySites }))
const myRequest = vi.hoisted(() => vi.fn(async () => null as unknown))
vi.mock('../data/siteRequests.ts', () => ({ myRequest }))
vi.mock('../data/subscriptions.ts', () => ({ getPlans: vi.fn(async () => ['basica']) }))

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
  m.loadInviteCode.mockResolvedValue('ABC123')
  m.rotateInviteCode.mockResolvedValue('NUEVO1')
  m.listMyAscents.mockResolvedValue([])
  fake.current.client.auth.updateUser.mockResolvedValue({ data: {}, error: null })
})
afterEach(() => vi.restoreAllMocks())

describe('código de invitación', () => {
  test('ni miembros ni admin lo ven en el perfil (vive en Administración)', async () => {
    asAdmin()
    renderPage()
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument()
    expect(screen.queryByText(/código de invitación/i)).not.toBeInTheDocument()
    expect(m.loadInviteCode).not.toHaveBeenCalled()
  })
})

describe('mis ascensiones', () => {
  const rows = [
    { id: 'a1', problemId: 'p1', problemName: 'Travesía', climbedOn: '2026-11-30', stars: 4, grade: 10, problemGrade: 10, attempts: 3 },
    { id: 'a2', problemId: 'p2', problemName: 'Techo azul', climbedOn: '2026-10-05', stars: 2, grade: 6, problemGrade: 6, attempts: null },
    { id: 'a3', problemId: 'p1', problemName: 'Travesía', climbedOn: '2026-09-01', stars: 3, grade: 10, problemGrade: 10, attempts: 1 },
  ]

  test('una tabla con fecha, bloque, estrellas y grado, y enlaza al bloque', async () => {
    asMember()
    m.listMyAscents.mockResolvedValue(rows.slice(0, 1))
    renderPage()
    const table = await screen.findByRole('table', { name: 'Mis ascensiones' })
    expect(within(table).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Fecha', 'Bloque', 'Estrellas', 'Grado', 'Intentos'])
    const cells = within(within(table).getAllByRole('row')[1]!).getAllByRole('cell')
    expect(cells.map((c) => c.textContent)).toEqual(['30/11/26', 'Travesía', '★ 4', '7A', '3'])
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
    expect(await screen.findByRole('heading', { name: 'Tu primera ascensión' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ir al muro' })).toHaveAttribute('href', '/')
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

test('sin insignias guardadas salen las cuatro de siempre; con ellas, las guardadas, y al tocar una se explica', async () => {
  const user = userEvent.setup()
  asMember()
  const mine = [{ userId: 'u1', name: 'Ana', hidden: false, problemId: 'p', climbedOn: '2026-03-01', createdAt: '2026-03-01T10:00:00Z', grade: 12, setterId: 's', noSharing: false }]
  m.listMyAscents.mockResolvedValue([{ id: 'a', problemId: 'p', problemName: 'Uno', climbedOn: '2026-03-01', stars: 3, grade: 12, problemGrade: 12 }])
  m.listClimbs.mockResolvedValue(mine)
  const { unmount } = renderPage()
  const section = await screen.findByRole('region', { name: 'Insignias' })
  expect(within(section).getAllByRole('listitem')).toHaveLength(4)
  expect(within(section).getByRole('button', { name: 'Primer 7B: ¡Hecha!' })).toBeInTheDocument()
  await user.click(within(section).getByRole('button', { name: '10 en un mes: 1/10' }))
  expect(screen.getByRole('dialog', { name: '10 en un mes' })).toHaveTextContent('Llevas 1 de 10')
  unmount()
  m.listBadgeDefs.mockResolvedValue([{ id: 'x', icon: '💪', kind: 'bloques', target: 1, name: 'Primer bloque' }])
  renderPage()
  const again = await screen.findByRole('region', { name: 'Insignias' })
  expect(within(again).getByRole('button', { name: 'Primer bloque: ¡Hecha!' })).toBeInTheDocument()
})

test('«Salir en el ranking» se apaga y se guarda', async () => {
  const user = userEvent.setup()
  asMember()
  renderPage()
  await user.click(await screen.findByRole('switch', { name: 'Salir en el ranking' }))
  expect(m.savePreferences).toHaveBeenCalledWith('u1', { hide_ranking: true })
})

test('con la cuenta gratuita, «Salir en el ranking» sale apagado y dice por qué', async () => {
  basic.value = false
  asMember()
  renderPage()
  const box = await screen.findByRole('switch', { name: 'Salir en el ranking' })
  expect(box).toBeDisabled()
  expect(box).not.toBeChecked()
  expect(screen.getByText('Hace falta la Básica')).toBeInTheDocument()
  basic.value = true
})

test('la cuenta, la contraseña y la suscripción van juntas en «Mi cuenta»', async () => {
  asMember()
  renderPage()
  expect(await screen.findByRole('link', { name: /Mi cuenta/ })).toHaveAttribute('href', '/perfil/cuenta')
  expect(screen.queryByLabelText('Contraseña nueva')).not.toBeInTheDocument()
})

test('la explicación del ranking sale al tocar la ⓘ', async () => {
  const user = userEvent.setup()
  asMember()
  renderPage()
  const info = await screen.findByRole('button', { name: 'Qué es salir en el ranking' })
  expect(screen.queryByText(/no cuentan en Comunidad/)).not.toBeInTheDocument()
  await user.click(info)
  expect(screen.getByText(/no cuentan en Comunidad/)).toBeInTheDocument()
})

test('quien lleva un rocódromo tiene su carpeta en Ajustes, solo si ya lo puede gestionar', async () => {
  asMember()
  m.listMyAscents.mockResolvedValue([])
  listMySites.mockResolvedValueOnce([{ id: 's1', name: 'Mi rocódromo', active: true }, { id: 's2', name: 'Sin activar', active: false }])
  renderPage()
  expect(await screen.findByRole('link', { name: /Mi rocódromo.*Paredes, códigos y personas/ })).toHaveAttribute('href', '/admin/paredes/s1')
  expect(screen.queryByText('Sin activar')).toBeNull()
  expect(screen.getByRole('link', { name: /¿Llevas otro rocódromo\?/ })).toHaveAttribute('href', '/mi-rocodromo?otro')
})

test('quien ya lleva uno ve también el que tiene en revisión', async () => {
  asMember()
  m.listMyAscents.mockResolvedValue([])
  listMySites.mockResolvedValueOnce([{ id: 's1', name: 'Mi rocódromo', active: true }])
  myRequest.mockResolvedValueOnce({ name: 'El segundo', state: 'pendiente', siteId: 's2' })
  renderPage()
  expect(await screen.findByRole('link', { name: /El segundo.*En revisión/ })).toHaveAttribute('href', '/mi-rocodromo')
  expect(screen.getByRole('link', { name: /Mi rocódromo.*Paredes, códigos y personas/ })).toBeInTheDocument()
  expect(screen.queryByText(/¿Llevas otro/)).toBeNull()
})

test.each([
  [null, '¿Llevas un rocódromo?Pide que lo añadamos a la app'],
  [{ name: 'Roco', state: 'pendiente' }, 'RocoEn revisión'],
  [{ name: 'Roco', state: 'cambios' }, 'RocoHacen falta otras fotos'],
  [{ name: 'Roco', state: 'aprobado', siteId: 's1' }, 'RocoAprobado: falta tu suscripción'],
  [{ name: 'Roco', state: 'aprobado', siteId: 'otro' }, '¿Llevas un rocódromo?Pide que lo añadamos a la app'],
  [{ name: 'Roco', state: 'rechazado' }, '¿Llevas un rocódromo?Tu solicitud no se aprobó'],
])('la fila del rocódromo dice cómo va la solicitud (%#)', async (request, text) => {
  asMember()
  m.listMyAscents.mockResolvedValue([])
  myRequest.mockResolvedValueOnce(request)
  listMySites.mockResolvedValueOnce((request as { siteId?: string } | null)?.siteId === 's1' ? [{ id: 's1', name: 'Roco', active: false }] : [])
  renderPage()
  const hint = text.slice(text.search(/[a-zó?][A-Z]/) + 1)
  const link = (await screen.findByText(hint)).closest('a')!
  expect(link).toHaveTextContent(text)
  expect(link).toHaveAttribute('href', '/mi-rocodromo')
})

test('el administrador general no la tiene: crea los sitios desde Administración', async () => {
  asAdmin()
  m.listMyAscents.mockResolvedValue([])
  renderPage()
  expect(await screen.findByRole('link', { name: /Administración/ })).toBeInTheDocument()
  expect(screen.queryByText('¿Llevas un rocódromo?')).toBeNull()
})

describe('la guía', () => {
  const newcomer = () => { m.auth.profile = { id: 'nueva', display_name: 'Ana', is_admin: false, guides_seen: [] } }
  const notice = (name: string) => screen.findByRole('dialog', { name }, { timeout: 3000 })

  test('sin ascensiones, «Tu progreso» señala la tarjeta de la primera', async () => {
    newcomer()
    renderPage()
    expect(await notice('Tu rocódromo')).toHaveTextContent('1 de 3')
    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    expect(await notice('Tu progreso')).toBeInTheDocument()
    expect(document.querySelector('[data-guia="progreso"]')).toHaveTextContent('Tu primera ascensión')
  })

  test('«Ver la guía otra vez» la abre al momento', async () => {
    m.auth.profile = { id: 'vista', display_name: 'Ana', is_admin: false, guides_seen: ['perfil-sitio', 'perfil-progreso', 'perfil-guia'] }
    m.auth.refreshProfile.mockImplementation(async () => { m.auth.profile = { ...m.auth.profile!, guides_seen: [] } })
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: /Ver la guía otra vez/ }))
    expect(await notice('Tu rocódromo')).toHaveTextContent('1 de 3')
    expect(restartGuide).toHaveBeenCalledExactlyOnceWith('vista')
  })

  test('si no se puede guardar, lo dice', async () => {
    asMember()
    restartGuide.mockRejectedValueOnce(new Error('No se pudo guardar'))
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: /Ver la guía otra vez/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo guardar')
  })
})
