import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'

const m = vi.hoisted(() => ({
  getRequest: vi.fn(), approveRequest: vi.fn(), askPhotos: vi.fn(), rejectRequest: vi.fn(), requestFiles: vi.fn(), asksManager: vi.fn(),
  createVersion: vi.fn(), listVersions: vi.fn(), setSubscription: vi.fn(), owner: true,
  members: [] as object[], plans: new Map<string, string[]>(),
}))
vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => ({ profile: { id: 'a', is_admin: true, is_owner: m.owner } }) }))
vi.mock('../data/siteRequests.ts', () => ({ getRequest: m.getRequest, approveRequest: m.approveRequest, askPhotos: m.askPhotos, rejectRequest: m.rejectRequest, requestFiles: m.requestFiles, asksManager: m.asksManager }))
vi.mock('../data/sites.ts', () => ({ listSites: async () => [{ id: 's1', name: 'Roco nuevo', kind: 'rocodromo', is_private: true, lat: 43.3, lng: -2.9, status: 'pendiente', group_id: null }] }))
vi.mock('../data/adminApi.ts', () => ({ createVersion: m.createVersion, listVersions: m.listVersions }))
vi.mock('../data/members.ts', () => ({ listMembers: async () => m.members }))
vi.mock('../data/subscriptions.ts', () => ({ listSubscriptions: async () => m.plans, setSubscription: m.setSubscription }))
vi.mock('./SiteMap.tsx', () => ({ default: (p: { picked: { lat: number } }) => <p>Mapa en {p.picked.lat}</p> }))
vi.mock('./PanelWizard.tsx', () => ({
  PanelWizard: (p: { versionId: string; startPosition: number; initialFiles: File[]; onDone: () => void }) => (
    <div>Asistente para {p.versionId} con {p.initialFiles.map((f) => f.name).join(', ')}<button type="button" onClick={p.onDone}>Terminar</button></div>
  ),
}))
vi.mock('../ui/TabBar.tsx', () => ({ TabBar: () => null }))
const { SiteRequestPage } = await import('./SiteRequestPage.tsx')

const Where = () => <output data-testid="ruta">{useLocation().pathname}</output>
const open = () => render(
  <MemoryRouter initialEntries={['/admin/solicitudes/r1']}>
    <Routes><Route path="/admin/solicitudes/:id" element={<SiteRequestPage />} /><Route path="*" element={null} /></Routes><Where />
  </MemoryRouter>,
)
const photo = (n: number, issue: string | null = null) => ({ path: `u1/r1/${n}.jpg`, position: n, issue, url: `https://f.test/${n}` })
const request = (over: object = {}) => ({ id: 'r1', siteId: 's1', userId: 'u1', name: 'Roco nuevo', kind: 'rocodromo', state: 'pendiente', note: null, createdAt: '2026-12-23T10:00:00Z', decidedAt: null, runsIt: false, photos: [photo(1), photo(2), photo(3)], ...over })

const member = (id: string, name: string, isAdmin = false) => ({ id, name, isAdmin, isGeneric: false, isOwner: isAdmin, joinedAt: '2026-12-02T10:00:00Z', problems: 0, firstName: null, lastName: null, nickname: null, isCoach: false, isSelfCoached: false })

beforeEach(() => {
  vi.clearAllMocks()
  m.members = [member('a', 'Ana', true), member('u1', 'Nerea'), member('u2', 'Iker')]
  m.plans = new Map([['u1', ['basica']], ['u2', ['basica', 'sitio']]])
  m.getRequest.mockResolvedValue(request())
  m.asksManager.mockResolvedValue(false)
  for (const f of [m.approveRequest, m.askPhotos, m.rejectRequest]) f.mockResolvedValue(undefined)
  m.requestFiles.mockImplementation(async (paths: string[]) => paths.map((p) => new File(['x'], p.split('/').pop()!)))
  m.createVersion.mockResolvedValue({ id: 'v9' })
  m.listVersions.mockResolvedValue([])
})

test('enseña las fotos, dónde está y quién lo pide', async () => {
  const user = userEvent.setup()
  open()
  expect(await screen.findByRole('heading', { name: 'Roco nuevo' })).toBeInTheDocument()
  expect(screen.getByText('Rocódromo · enviado el 23 dic')).toBeInTheDocument()
  expect(await screen.findByText('Mapa en 43.3')).toBeInTheDocument()
  expect(screen.getByRole('list', { name: 'Quién lo pide' })).toHaveTextContent('NereaDesde el 2 dic · Básica')
  expect(screen.getByText('NE')).toBeInTheDocument()
  const big = screen.getByRole('button', { name: 'Ampliar la foto 1' })
  expect(big).toHaveTextContent('1 de 3')
  await user.click(screen.getByRole('button', { name: 'Foto 3' }))
  await user.click(screen.getByRole('button', { name: 'Ampliar la foto 3' }))
  expect(within(screen.getByRole('dialog')).getByRole('img')).toHaveAttribute('src', 'https://f.test/3')
})

const approve = () => screen.findByRole('button', { name: 'Aprobar rocódromo' })

test('aprobar sin tocar nada: lo llevas tú, y va a la carpeta del rocódromo', async () => {
  const user = userEvent.setup()
  open()
  await screen.findByRole('button', { name: /Quién lo llevará.*Tú/ })
  await user.click(await approve())
  expect(m.approveRequest).toHaveBeenCalledWith('r1', { managers: ['a'], withPlan: [] })
  await waitFor(() => expect(screen.getByTestId('ruta')).toHaveTextContent('/admin/paredes/s1'))
})

describe('quién lo llevará', () => {
  const row = (name: RegExp) => screen.findByRole('button', { name })

  test('quien lo pide, solo si ya es administrador de sitio', async () => {
    m.plans = new Map([['u1', ['basica', 'sitio']]])
    const { unmount } = open()
    expect(await row(/Quién lo llevará.*Nerea/)).toBeInTheDocument()
    unmount()
    // Con la pregunta encendida y sin decir que lo lleva, tú
    m.asksManager.mockResolvedValue(true)
    const second = open()
    expect(await row(/Quién lo llevará.*Tú/)).toBeInTheDocument()
    second.unmount()
    m.getRequest.mockResolvedValue(request({ runsIt: true }))
    open()
    expect(await row(/Quién lo llevará.*Nerea/)).toBeInTheDocument()
  })

  test('si dice que lo lleva pero le falta la suscripción, se ve, y sigues tú', async () => {
    m.asksManager.mockResolvedValue(true)
    m.getRequest.mockResolvedValue(request({ runsIt: true }))
    open()
    expect(await row(/Quién lo llevará.*Tú/)).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Quién lo pide' })).toHaveTextContent('NereaDice que lo lleva · Básica')
  })

  test('se elige a varias personas, y se dice a quién se le activa la suscripción', async () => {
    const user = userEvent.setup()
    open()
    await user.click(await row(/Quién lo llevará/))
    const sheet = screen.getByRole('dialog', { name: '¿Quién lo llevará?' })
    expect(sheet).toHaveTextContent('Lo ha pedido · Básica')
    await user.click(within(sheet).getByRole('button', { name: /Nerea/ }))
    await user.click(within(sheet).getByRole('button', { name: /Iker/ }))
    await user.click(within(sheet).getByRole('button', { name: /Administrador principal/ }))
    await user.click(within(sheet).getByRole('button', { name: 'Guardar' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(await row(/Quién lo llevará.*Nerea e Iker/)).toBeInTheDocument()
    expect(screen.getByText('Al aprobar se activa la suscripción de Nerea.')).toBeInTheDocument()
    // Elegir no guarda nada: se guarda al aprobar
    expect(m.approveRequest).not.toHaveBeenCalled()
    await user.click(await approve())
    expect(m.approveRequest).toHaveBeenCalledWith('r1', { managers: ['u1', 'u2'], withPlan: ['u1'] })
  })

  test('sin activarle la suscripción, avisa de que no podrá', async () => {
    const user = userEvent.setup()
    open()
    await user.click(await row(/Quién lo llevará/))
    await user.click(screen.getByRole('button', { name: /Nerea/ }))
    await user.click(screen.getByRole('switch'))
    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(screen.getByText(/Nerea todavía no puede gestionarlo/)).toBeInTheDocument()
    await user.click(await approve())
    expect(m.approveRequest).toHaveBeenCalledWith('r1', { managers: ['a', 'u1'], withPlan: [] })
  })

  test('si no se puede saber, no lo afirma y decide la base; y ya decidida, no sale', async () => {
    m.asksManager.mockRejectedValue(new Error('red'))
    const user = userEvent.setup()
    const { unmount } = open()
    await screen.findByRole('list', { name: 'Quién lo pide' })
    expect(screen.queryByText('Quién lo llevará')).toBeNull()
    await user.click(await approve())
    expect(m.approveRequest).toHaveBeenCalledWith('r1', undefined)
    unmount()
    m.asksManager.mockResolvedValue(false)
    m.getRequest.mockResolvedValue(request({ state: 'aprobado' }))
    open()
    await screen.findByRole('list', { name: 'Quién lo pide' })
    expect(screen.queryByText('Quién lo llevará')).toBeNull()
  })
})

test('pedir otras fotos: hay que marcar cuál y qué le pasa', async () => {
  const user = userEvent.setup()
  open()
  await user.click(await screen.findByRole('button', { name: 'Pedir otras fotos' }))
  const sheet = screen.getByRole('dialog')
  expect(sheet).toHaveTextContent('Le llegará a Nerea en su solicitud.')
  const send = within(sheet).getByRole('button', { name: 'Pedir otras fotos' })
  expect(send).toBeDisabled()
  await user.click(within(sheet).getByRole('button', { name: 'Foto 3' }))
  expect(send).toBeDisabled()
  await user.click(within(sheet).getByRole('button', { name: 'Movida' }))
  await user.type(within(sheet).getByLabelText('Algo más (opcional)'), 'Ponte más lejos')
  m.getRequest.mockResolvedValue(request({ state: 'cambios', photos: [photo(1), photo(2), photo(3, 'Movida')] }))
  await user.click(send)
  expect(m.askPhotos).toHaveBeenCalledWith('r1', { 'u1/r1/3.jpg': 'Movida' }, 'Ponte más lejos')
  expect(await screen.findByText('Esperando otra foto 3.')).toBeInTheDocument()
})

test('rechazar exige un motivo', async () => {
  const user = userEvent.setup()
  open()
  await user.click(await screen.findByRole('button', { name: 'Rechazar' }))
  const sheet = screen.getByRole('dialog')
  const send = within(sheet).getByRole('button', { name: 'Rechazar solicitud' })
  expect(send).toBeDisabled()
  await user.type(within(sheet).getByLabelText('Motivo'), 'No es un rocódromo')
  await user.click(send)
  expect(m.rejectRequest).toHaveBeenCalledWith('r1', 'No es un rocódromo')
  await waitFor(() => expect(screen.getByTestId('ruta')).toHaveTextContent('/admin'))
})

test('un aviso de la base se enseña en la hoja y no la cierra', async () => {
  m.rejectRequest.mockRejectedValue(new Error('Borra antes la pared que has montado'))
  const user = userEvent.setup()
  open()
  await user.click(await screen.findByRole('button', { name: 'Rechazar' }))
  await user.type(screen.getByLabelText('Motivo'), 'No')
  await user.click(screen.getByRole('button', { name: 'Rechazar solicitud' }))
  expect(await within(screen.getByRole('dialog')).findByRole('alert')).toHaveTextContent('Borra antes la pared')
})

describe('montar la pared', () => {
  test('crea una sola pared en ese sitio y abre el asistente con las fotos elegidas', async () => {
    const user = userEvent.setup()
    open()
    await user.click(await screen.findByRole('button', { name: 'Montar la pared con estas fotos' }))
    const sheet = screen.getByRole('dialog')
    expect(within(sheet).getByRole('button', { name: 'Empezar con 3 fotos' })).toBeEnabled()
    await user.click(within(sheet).getByRole('button', { name: 'Foto 2' }))
    await user.click(within(sheet).getByRole('button', { name: 'Empezar con 2 fotos' }))
    expect(await screen.findByText(/Asistente para v9 con 1.jpg, 3.jpg/)).toBeInTheDocument()
    expect(m.createVersion).toHaveBeenCalledTimes(1)
    expect(m.createVersion).toHaveBeenCalledWith('Pared principal', 's1', true)
    await user.click(screen.getByRole('button', { name: 'Terminar' }))
    await waitFor(() => expect(screen.getByTestId('ruta')).toHaveTextContent('/admin/paredes/s1'))
  })

  test('si se dejó a medias, sigue con esa pared vacía en vez de crear otra', async () => {
    m.listVersions.mockResolvedValue([
      { id: 'otra', site_id: 's2', name: 'Pared principal', published_at: null, panels: [] },
      { id: 'con-fotos', site_id: 's1', name: 'Pared principal', published_at: null, panels: [{ id: 'p' }] },
      { id: 'a-medias', site_id: 's1', name: 'Pared principal', published_at: null, panels: [] },
    ])
    const user = userEvent.setup()
    open()
    await user.click(await screen.findByRole('button', { name: 'Montar la pared con estas fotos' }))
    await user.click(screen.getByRole('button', { name: 'Empezar con 3 fotos' }))
    expect(await screen.findByText(/Asistente para a-medias/)).toBeInTheDocument()
    expect(m.createVersion).not.toHaveBeenCalled()
  })

  test('si no se pueden bajar las fotos, no deja una pared vacía', async () => {
    m.requestFiles.mockRejectedValue(new Error('No se pudieron descargar las fotos. Vuelve a intentarlo'))
    const user = userEvent.setup()
    open()
    await user.click(await screen.findByRole('button', { name: 'Montar la pared con estas fotos' }))
    await user.click(screen.getByRole('button', { name: 'Empezar con 3 fotos' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron descargar')
    expect(m.createVersion).not.toHaveBeenCalled()
  })

  test('las que hay que repetir empiezan sin marcar', async () => {
    m.getRequest.mockResolvedValue(request({ state: 'cambios', photos: [photo(1), photo(2, 'Oscura')] }))
    const user = userEvent.setup()
    open()
    await user.click(await screen.findByRole('button', { name: 'Montar la pared con estas fotos' }))
    expect(screen.getByRole('button', { name: 'Empezar con 1 foto' })).toBeEnabled()
  })
})

test('aprobada: ya no se decide, pero se puede montar la pared', async () => {
  m.getRequest.mockResolvedValue(request({ state: 'aprobado', decidedAt: '2026-12-26T10:00:00Z' }))
  open()
  expect(await screen.findByRole('button', { name: 'Montar la pared con estas fotos' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Aprobar rocódromo' })).toBeNull()
})

test('a otro administrador le dice quién la revisa', async () => {
  m.owner = false
  m.getRequest.mockResolvedValue(null)
  open()
  expect(await screen.findByText('Solo la revisa el administrador principal.')).toBeInTheDocument()
  expect(screen.queryByText(/ya no está/)).toBeNull()
  m.owner = true
})

test('si ya no está, lo dice', async () => {
  m.getRequest.mockResolvedValue(null)
  open()
  expect(await screen.findByText('Esta solicitud ya no está: se retiró o ya se resolvió.')).toBeInTheDocument()
})
