import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'

const api = vi.hoisted(() => ({
  listVersions: vi.fn(), listSites: vi.fn(), listBadgeDefs: vi.fn(), listMembers: vi.fn(), loadInviteCode: vi.fn(), rotateInviteCode: vi.fn(),
  codeRequired: vi.fn(), setCodeRequired: vi.fn(),
}))
const auth = vi.hoisted(() => ({ profile: { id: 'yo', is_owner: true } }))
vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => auth }))
vi.mock('../data/adminApi.ts', () => ({ listVersions: api.listVersions }))
vi.mock('../data/sites.ts', () => ({ listSites: api.listSites }))
vi.mock('../data/badges.ts', () => ({ listBadgeDefs: api.listBadgeDefs }))
vi.mock('../data/members.ts', () => ({ listMembers: api.listMembers }))
vi.mock('../data/profiles.ts', () => ({ loadInviteCode: api.loadInviteCode, rotateInviteCode: api.rotateInviteCode, codeRequired: api.codeRequired, setCodeRequired: api.setCodeRequired }))

const requests = vi.hoisted(() => ({ listOpenRequests: vi.fn(async () => [] as unknown[]), listSiteAdmins: vi.fn(async () => [] as unknown[]), listSubscriptions: vi.fn(async () => new Map<string, string[]>()), paidAccounts: vi.fn(async () => false), setPaidAccounts: vi.fn(async (_v: boolean) => {}), listPlanRequests: vi.fn(async () => [] as unknown[]) }))
const live = vi.hoisted(() => ({ cb: () => {} }))
vi.mock('../data/siteRequests.ts', () => ({ listOpenRequests: requests.listOpenRequests, watchRequests: (cb: () => void) => { live.cb = cb; return () => {} } }))
vi.mock('../data/siteAdmin.ts', () => ({ listSiteAdmins: requests.listSiteAdmins }))
vi.mock('../data/subscriptions.ts', () => ({ listSubscriptions: requests.listSubscriptions, paidAccounts: requests.paidAccounts, setPaidAccounts: requests.setPaidAccounts, listPlanRequests: requests.listPlanRequests }))

const { AdminPage } = await import('./AdminPage.tsx')
const page = () => render(<MemoryRouter><AdminPage /></MemoryRouter>)

beforeEach(() => {
  vi.clearAllMocks()
  api.listVersions.mockResolvedValue([
    { id: 'a', site_id: 's1', name: 'Test 3', published_at: '2026-11-30' },
    { id: 'b', site_id: 's1', name: 'Borrador 1', published_at: null },
  ])
  api.listSites.mockResolvedValue([{ id: 's1', name: 'Muro', status: 'aprobado' }, { id: 's2', name: 'Nuevo', status: 'pendiente' }])
  api.listMembers.mockResolvedValue(new Array(10).fill({}))
  api.listBadgeDefs.mockResolvedValue(new Array(6).fill({}))
  api.loadInviteCode.mockResolvedValue('K7M2Q9XB')
  api.codeRequired.mockResolvedValue(true)
  api.setCodeRequired.mockResolvedValue(undefined)
  auth.profile.is_owner = true
})

describe('AdminPage', () => {
  test('vuelve al perfil, no al muro', () => {
    page()
    expect(screen.getByRole('link', { name: 'Volver al perfil' })).toHaveAttribute('href', '/perfil')
    expect(screen.queryByText(/Volver al muro/)).not.toBeInTheDocument()
  })

  test('arriba lo pendiente, y los accesos con su contador', async () => {
    page()
    const porHacer = await screen.findByRole('region', { name: 'Por hacer' })
    expect(await within(porHacer).findByRole('link', { name: 'Revisar Nuevo' })).toHaveAttribute('href', '/admin/paredes/s2')
    expect(within(porHacer).getByRole('link', { name: 'Revisar Borrador 1' })).toHaveAttribute('href', '/admin/paredes/s1')
    const accesos = screen.getByRole('navigation', { name: 'Secciones de administración' })
    expect(await within(accesos).findByText('2 sitios · 2 paredes')).toBeInTheDocument()
    expect(within(accesos).getByText('10 personas')).toBeInTheDocument()
    expect(within(accesos).getByRole('link', { name: /Insignias/ })).toHaveAttribute('href', '/admin/insignias')
    expect(screen.queryByText('Pared actual')).not.toBeInTheDocument()
  })

  const abrir = async (user: ReturnType<typeof userEvent.setup>) => {
    await screen.findByText('K7M2Q9XB')
    await user.click(screen.getByRole('button', { name: /Código de invitación/ }))
    return screen.getByRole('dialog', { name: 'Código de invitación' })
  }

  test('cambiar el código pide confirmación y enseña el nuevo', async () => {
    const user = userEvent.setup()
    api.rotateInviteCode.mockResolvedValue('NUEVO123')
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    page()
    const hoja = await abrir(user)
    await user.click(within(hoja).getByRole('button', { name: 'Cambiar código' }))
    expect(await within(hoja).findByText('NUEVO123')).toBeInTheDocument()
    expect(within(hoja).getByRole('status')).toHaveTextContent('Código cambiado')
  })

  test('copiar el código lo deja en el portapapeles', async () => {
    const user = userEvent.setup()
    page()
    const hoja = await abrir(user)
    await user.click(within(hoja).getByRole('button', { name: 'Copiar código' }))
    expect(await navigator.clipboard.readText()).toBe('K7M2Q9XB')
    expect(within(hoja).getByRole('status')).toHaveTextContent('Código copiado')
  })

  test('el principal deja de pedir código solo si lo confirma', async () => {
    const user = userEvent.setup()
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true)
    page()
    const pedir = await screen.findByRole('switch', { name: 'Pedir código para registrarse' })
    expect(pedir).toBeChecked()
    await user.click(pedir)
    expect(api.setCodeRequired).not.toHaveBeenCalled()
    await user.click(pedir)
    expect(api.setCodeRequired).toHaveBeenCalledWith(false)
    expect(pedir).not.toBeChecked()
    // Volver a pedirlo no necesita confirmación; si no se guarda, vuelve atrás y lo dice
    api.setCodeRequired.mockRejectedValue(new Error('x'))
    await user.click(pedir)
    expect(confirm).toHaveBeenCalledTimes(2)
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo guardar')
    expect(pedir).not.toBeChecked()
    confirm.mockRestore()
  })

  test('otro administrador no ve el interruptor', async () => {
    auth.profile.is_owner = false
    page()
    expect(await screen.findByText('K7M2Q9XB')).toBeInTheDocument()
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
  })

  test('si un dato falla, el resto de la portada se ve igual', async () => {
    api.listMembers.mockRejectedValue(new Error('x'))
    page()
    expect(await screen.findByText('K7M2Q9XB')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Usuarios/ })).toBeInTheDocument()
  })
})

describe('Los dos carriles de un rocódromo', () => {
  beforeEach(() => {
    api.listMembers.mockResolvedValue([{ id: 'u1', name: 'Nerea' }, { id: 'u2', name: 'Iker' }])
    requests.listOpenRequests.mockResolvedValue([
      { id: 'r1', siteId: 's2', userId: 'u1', name: 'Nuevo', state: 'pendiente', photos: [{}, {}, {}] },
      { id: 'r2', siteId: 's3', userId: 'u2', name: 'Otro', state: 'cambios', photos: [{}] },
    ])
    requests.listSiteAdmins.mockResolvedValue([{ siteId: 's1', userId: 'u2' }, { siteId: 's1', userId: 'u1' }])
    requests.listSubscriptions.mockResolvedValue(new Map([['u1', ['basica', 'sitio']], ['u2', ['basica']]]))
  })

  test('la solicitud se revisa y la suscripción se activa, cada una por su lado', async () => {
    page()
    const todo = await screen.findByRole('region', { name: 'Por hacer' })
    expect(await within(todo).findByText('Lo pide Nerea · 3 fotos')).toBeInTheDocument()
    expect(within(todo).getByRole('link', { name: 'Revisar Nuevo' })).toHaveAttribute('href', '/admin/solicitudes/r1')
    expect(within(todo).getByText('Esperando otras fotos de Iker')).toBeInTheDocument()
    expect(await within(todo).findByText('Rocódromo aprobado, sin suscripción')).toBeInTheDocument()
    expect(within(todo).getByRole('link', { name: 'Activar la suscripción de Iker' })).toHaveAttribute('href', '/admin/usuarios?usuario=u2')
    expect(within(todo).queryByRole('link', { name: /suscripción de Nerea/ })).toBeNull()
  })

  test('una solicitud que llega con la pantalla abierta sale sin recargar', async () => {
    requests.listOpenRequests.mockResolvedValueOnce([])
    page()
    await waitFor(() => expect(requests.listOpenRequests).toHaveBeenCalledTimes(1))
    requests.listOpenRequests.mockResolvedValueOnce([{ id: 'r9', siteId: 's9', userId: 'u', name: 'Roco nuevo', state: 'pendiente', photos: [] }])
    act(() => live.cb())
    expect(await screen.findByRole('link', { name: 'Revisar Roco nuevo' })).toHaveAttribute('href', '/admin/solicitudes/r9')
  })

  test('los rocódromos que lleva el principal no le piden activar nada', async () => {
    requests.listSiteAdmins.mockResolvedValue([{ siteId: 's1', userId: 'yo' }, { siteId: 's2', userId: 'u2' }])
    page()
    const todo = await screen.findByRole('region', { name: 'Por hacer' })
    expect(await within(todo).findByRole('link', { name: 'Activar la suscripción de Iker' })).toBeInTheDocument()
    expect(within(todo).getAllByRole('link', { name: /Activar/ })).toHaveLength(1)
  })

  test('con muchas solicitudes salen tres, y el resto al pedirlo', async () => {
    const user = userEvent.setup()
    requests.listOpenRequests.mockResolvedValue(Array.from({ length: 8 }, (_, i) => ({ id: `q${i}`, siteId: `x${i}`, userId: 'u1', name: `Pedido ${i}`, state: 'pendiente', photos: [{}] })))
    requests.listSiteAdmins.mockResolvedValue([])
    api.listSites.mockResolvedValue([])
    api.listVersions.mockResolvedValue([])
    page()
    const todo = await screen.findByRole('region', { name: 'Por hacer' })
    const more = await within(todo).findByRole('button', { name: 'Ver 5 más' })
    expect(within(todo).getAllByRole('link').map((a) => a.getAttribute('aria-label'))).toEqual(['Revisar Pedido 0', 'Revisar Pedido 1', 'Revisar Pedido 2'])
    await user.click(more)
    expect(within(todo).getAllByRole('link')).toHaveLength(8)
    expect(within(todo).queryByRole('button')).toBeNull()
    // El foco sigue donde estaba, en la primera que aparece
    expect(within(todo).getByRole('link', { name: 'Revisar Pedido 3' })).toHaveFocus()
  })

  test('a un administrador no le hace falta la suscripción', async () => {
    api.listMembers.mockResolvedValue([{ id: 'u1', name: 'Nerea' }, { id: 'u2', name: 'Iker', isAdmin: true }])
    page()
    const todo = await screen.findByRole('region', { name: 'Por hacer' })
    expect(await within(todo).findByText('Lo pide Nerea · 3 fotos')).toBeInTheDocument()
    await within(await screen.findByRole('navigation', { name: 'Secciones de administración' })).findByText('2 personas')
    expect(within(todo).queryByRole('link', { name: 'Activar la suscripción de Iker' })).toBeNull()
  })

  test('otro administrador no ve las solicitudes ni activa nada', async () => {
    auth.profile.is_owner = false
    page()
    await screen.findByRole('region', { name: 'Por hacer' })
    expect(requests.listOpenRequests).not.toHaveBeenCalled()
    expect(requests.listSiteAdmins).not.toHaveBeenCalled()
  })
})

describe('Activar cuentas de pago', () => {
  const interruptor = () => screen.findByRole('switch', { name: 'Activar cuentas de pago' })
  beforeEach(() => {
    api.listMembers.mockResolvedValue([{ id: 'u1', name: 'Nerea' }, { id: 'u2', name: 'Iker' }])
    requests.listOpenRequests.mockResolvedValue([])
    requests.listSiteAdmins.mockResolvedValue([])
    requests.listSubscriptions.mockResolvedValue(new Map())
    requests.paidAccounts.mockResolvedValue(false)
    requests.listPlanRequests.mockResolvedValue([])
  })
  afterEach(() => vi.restoreAllMocks())

  test('nace apagado; al encenderlo explica qué aparece y que la app no cobra', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    const user = userEvent.setup()
    page()
    const pagos = await interruptor()
    expect(pagos).not.toBeChecked()
    expect(requests.listPlanRequests).not.toHaveBeenCalled()
    await user.click(pagos)
    expect(confirm.mock.calls[0]![0]).toMatch(/pedir.*no cobra/i)
    expect(requests.setPaidAccounts).not.toHaveBeenCalled()
    await user.click(pagos)
    expect(requests.setPaidAccounts).toHaveBeenCalledWith(true)
    expect(pagos).toBeChecked()
    // Apagarlo no pregunta: no se pierde nada
    await user.click(pagos)
    expect(requests.setPaidAccounts).toHaveBeenLastCalledWith(false)
    expect(confirm).toHaveBeenCalledTimes(2)
  })

  test('si no se guarda, vuelve a como estaba', async () => {
    requests.paidAccounts.mockResolvedValue(true)
    requests.setPaidAccounts.mockRejectedValueOnce(new Error('x'))
    const user = userEvent.setup()
    page()
    const pagos = await interruptor()
    await user.click(pagos)
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo guardar')
    expect(pagos).toBeChecked()
  })

  test('encendido, lo que pide cada persona sale en «Por hacer», una vez por persona', async () => {
    requests.paidAccounts.mockResolvedValue(true)
    requests.listSiteAdmins.mockResolvedValue([{ siteId: 's1', userId: 'u2' }])
    requests.listPlanRequests.mockResolvedValue([
      { userId: 'u1', plan: 'entrenador', since: '2026-12-24' }, { userId: 'u2', plan: 'sitio', since: '2026-12-24' }, { userId: 'u1', plan: 'basica', since: '2026-12-25' },
    ])
    const user = userEvent.setup()
    page()
    const todo = await screen.findByRole('region', { name: 'Por hacer' })
    expect(await within(todo).findByText('Quiere los planes Entrenador y Básica')).toBeInTheDocument()
    expect(within(todo).getByText('Quiere el plan Administrador de sitio')).toBeInTheDocument()
    expect(within(todo).getByRole('link', { name: 'Activar lo que pide Nerea' })).toHaveAttribute('href', '/admin/usuarios?usuario=u1')
    // Iker lleva un rocódromo sin suscripción, pero ya la ha pedido: no sale dos veces
    expect(within(todo).queryByText('Rocódromo aprobado, sin suscripción')).toBeNull()
    // Al apagarlo desaparecen
    await user.click(await interruptor())
    expect(within(todo).queryByText(/Quiere/)).toBeNull()
  })

  test('otro administrador no lo ve', async () => {
    auth.profile.is_owner = false
    page()
    expect(await screen.findByText('K7M2Q9XB')).toBeInTheDocument()
    expect(screen.queryByRole('switch')).toBeNull()
  })
})
