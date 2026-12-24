import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'

const m = vi.hoisted(() => ({
  myRequest: vi.fn(), sendSiteRequest: vi.fn(), replacePhoto: vi.fn(), withdrawRequest: vi.fn(async (..._a: unknown[]) => {}), listMySites: vi.fn(), requestPhoto: vi.fn(),
}))
vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => ({ profile: { id: 'u1', is_admin: false } }) }))
vi.mock('../data/siteAdmin.ts', () => ({ listMySites: m.listMySites }))
vi.mock('../data/subscriptions.ts', () => ({ getPlans: async () => ['basica'] }))
vi.mock('../data/siteRequests.ts', () => ({ MAX_REQUEST_PHOTOS: 6, myRequest: m.myRequest, sendSiteRequest: m.sendSiteRequest, replacePhoto: m.replacePhoto, withdrawRequest: m.withdrawRequest }))
vi.mock('../lib/image/requestPhoto.ts', () => ({ requestPhoto: m.requestPhoto }))
vi.mock('../admin/SiteMap.tsx', () => ({ default: ({ onPick }: { onPick: (p: { lat: number; lng: number }) => void }) => <button type="button" onClick={() => onPick({ lat: 1, lng: 2 })}>Mapa</button> }))
vi.mock('../ui/TabBar.tsx', () => ({ TabBar: () => null }))
const { MySitePage } = await import('./MySitePage.tsx')

const open = (path = '/mi-rocodromo') => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes><Route path="/mi-rocodromo" element={<MySitePage />} /><Route path="/admin/paredes/:id" element={<p>Mi carpeta</p>} /></Routes>
  </MemoryRouter>,
)
const photo = (n: number, issue: string | null = null) => ({ path: `u1/r1/${n}.jpg`, position: n, issue, url: `https://f.test/${n}` })
const request = (over: object = {}) => ({
  id: 'r1', siteId: 's1', userId: 'u1', name: 'Roco nuevo', kind: 'rocodromo', state: 'pendiente', note: null,
  createdAt: '2026-12-23T10:00:00Z', decidedAt: null, photos: [photo(1), photo(2), photo(3)], ...over,
})
const jpg = (name: string) => new File(['x'], name, { type: 'image/jpeg' })

beforeEach(() => {
  vi.clearAllMocks()
  URL.createObjectURL = () => 'blob:x'
  URL.revokeObjectURL = () => {}
  m.listMySites.mockResolvedValue([])
  m.myRequest.mockResolvedValue(null)
  m.sendSiteRequest.mockResolvedValue(undefined)
  m.requestPhoto.mockImplementation(async (f: File) => { if (f.name === 'nota.pdf') throw new Error('No puedo leer esta foto; expórtala como JPG'); return new Blob(['x']) })
})

describe('pedirlo', () => {
  test('no se envía hasta tener nombre, ubicación y fotos, y dice qué falta', async () => {
    const user = userEvent.setup()
    open()
    const send = await screen.findByRole('button', { name: 'Enviar a revisión' })
    expect(send).toBeDisabled()
    expect(screen.getByText('Te falta: el nombre, la ubicación y alguna foto.')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Nombre'), 'Roco nuevo')
    await user.click(await screen.findByRole('button', { name: 'Mapa' }))
    expect(screen.getByText('Te falta: alguna foto.')).toBeInTheDocument()
    await user.upload(screen.getByLabelText('Añadir fotos'), [jpg('a.jpg'), jpg('b.jpg')])
    await waitFor(() => expect(send).toBeEnabled())
    m.myRequest.mockResolvedValue(request())
    await user.click(send)
    expect(m.sendSiteRequest).toHaveBeenCalledWith(expect.objectContaining({ userId: 'u1', name: 'Roco nuevo', kind: 'rocodromo', lat: 1, lng: 2, photos: [expect.anything(), expect.anything()] }))
    expect(await screen.findByText('En revisión')).toBeInTheDocument()
  })

  test('si se corta, conserva lo escrito y reintenta con el mismo identificador', async () => {
    m.sendSiteRequest.mockRejectedValueOnce(new Error('No se pudo subir la foto 1. Vuelve a intentarlo'))
    const user = userEvent.setup()
    open()
    await user.type(await screen.findByLabelText('Nombre'), 'Roco')
    await user.click(await screen.findByRole('button', { name: 'Mapa' }))
    await user.upload(screen.getByLabelText('Añadir fotos'), jpg('a.jpg'))
    const send = screen.getByRole('button', { name: 'Enviar a revisión' })
    await waitFor(() => expect(send).toBeEnabled())
    await user.click(send)
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo subir la foto 1')
    expect(screen.getByLabelText('Nombre')).toHaveValue('Roco')
    await user.click(send)
    await waitFor(() => expect(m.sendSiteRequest).toHaveBeenCalledTimes(2))
    const [a, b] = m.sendSiteRequest.mock.calls.map((c) => c[0] as { id: string; photos: { id: string }[] })
    expect(b!.id).toBe(a!.id)
    expect(b!.photos[0]!.id).toBe(a!.photos[0]!.id)
  })

  test('seis fotos como mucho, se quitan, y un archivo que no es foto avisa', async () => {
    const user = userEvent.setup({ applyAccept: false })
    open()
    await user.upload(await screen.findByLabelText('Añadir fotos'), [...Array(7)].map((_, i) => jpg(`${i}.jpg`)))
    await waitFor(() => expect(screen.getAllByRole('button', { name: /^Quitar la foto/ })).toHaveLength(6))
    expect(screen.queryByLabelText('Añadir fotos')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Quitar la foto 2' }))
    expect(screen.getAllByRole('button', { name: /^Quitar la foto/ })).toHaveLength(5)
    await user.upload(screen.getByLabelText('Añadir fotos'), new File(['x'], 'nota.pdf', { type: 'application/pdf' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No puedo leer esta foto')
    expect(screen.getAllByRole('button', { name: /^Quitar la foto/ })).toHaveLength(5)
  })
})

describe('cómo va', () => {
  const lanes = async () => within(await screen.findByRole('list', { name: 'Cómo va' })).getAllByRole('listitem').map((li) => li.textContent)

  test('en revisión: los dos carriles y retirarla', async () => {
    m.myRequest.mockResolvedValue(request())
    const user = userEvent.setup()
    open()
    expect(await lanes()).toEqual(['Tu rocódromoEstamos mirando el sitio y las fotosEn revisión', 'Tu suscripciónLa de administrador va aparteSin activar'])
    expect(screen.getByText('Rocódromo · enviado el 23 dic')).toBeInTheDocument()
    expect(screen.getAllByRole('img', { name: /^Foto/ })).toHaveLength(3)
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    m.myRequest.mockResolvedValue(null)
    await user.click(screen.getByRole('button', { name: 'Retirar solicitud' }))
    expect(m.withdrawRequest).toHaveBeenCalledWith('r1')
    expect(await screen.findByRole('button', { name: 'Enviar a revisión' })).toBeInTheDocument()
  })

  test('otras fotos: dice cuál y por qué, y se cambia solo esa', async () => {
    m.myRequest.mockResolvedValue(request({ state: 'cambios', note: 'Hazla de día', photos: [photo(1), photo(2), photo(3, 'Movida')] }))
    m.replacePhoto.mockResolvedValue(undefined)
    const user = userEvent.setup()
    open()
    expect((await lanes())[0]).toBe('Tu rocódromoHacen falta otras fotosTe toca a ti')
    expect(screen.getByText('La foto 3 no sirve')).toBeInTheDocument()
    expect(screen.getByText('Sale movida. Hazla de día.')).toBeInTheDocument()
    m.myRequest.mockResolvedValue(request())
    await user.upload(screen.getByLabelText('Cambiar la foto 3'), jpg('nueva.jpg'))
    expect(m.replacePhoto).toHaveBeenCalledWith(expect.objectContaining({ id: 'r1' }), 'u1/r1/3.jpg', expect.any(Blob))
    expect(await screen.findByText('En revisión')).toBeInTheDocument()
  })

  test('aprobado sin suscripción: ya casi está', async () => {
    m.myRequest.mockResolvedValue(request({ state: 'aprobado', decidedAt: '2026-12-26T10:00:00Z' }))
    m.listMySites.mockResolvedValue([{ id: 's1', name: 'Roco nuevo', active: false }])
    open()
    expect(await lanes()).toEqual(['Tu rocódromoSitio y fotos correctosAprobado', 'Tu suscripciónLa de administrador va aparteFalta'])
    expect(screen.getByText('Rocódromo · aprobado el 26 dic')).toBeInTheDocument()
    expect(screen.getByText('Ya casi está')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Retirar solicitud' })).toBeNull()
  })

  test('sin aprobar: el motivo, y se puede pedir otra vez', async () => {
    m.myRequest.mockResolvedValue(request({ state: 'rechazado', siteId: null, note: 'Es un muro particular', photos: [] }))
    const user = userEvent.setup()
    open()
    expect(await screen.findByText('Es un muro particular')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Pedir otra vez' }))
    expect(screen.getByLabelText('Nombre')).toHaveValue('')
  })

  test('quien ya lleva uno puede pedir otro, y ver cómo va', async () => {
    m.listMySites.mockResolvedValue([{ id: 's1', name: 'Mi roco', active: true }])
    m.myRequest.mockResolvedValue(request({ state: 'aprobado', siteId: 's1' }))
    const { unmount } = open('/mi-rocodromo?otro')
    expect(await screen.findByRole('button', { name: 'Enviar a revisión' })).toBeInTheDocument()
    unmount()
    m.myRequest.mockResolvedValue(request({ siteId: 's2', name: 'El segundo' }))
    open()
    expect(await screen.findByRole('heading', { name: 'El segundo' })).toBeInTheDocument()
    expect(screen.getByText('En revisión')).toBeInTheDocument()
  })

  test('con todo en marcha va a su carpeta', async () => {
    m.listMySites.mockResolvedValue([{ id: 's1', name: 'Roco nuevo', active: true }])
    open()
    expect(await screen.findByText('Mi carpeta')).toBeInTheDocument()
  })

  test('sin conexión no enseña el formulario vacío: deja reintentar', async () => {
    m.myRequest.mockRejectedValueOnce(new Error('No se pudo cargar tu solicitud'))
    const user = userEvent.setup()
    open()
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo cargar tu solicitud')
    expect(screen.queryByLabelText('Nombre')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByLabelText('Nombre')).toBeInTheDocument()
  })
})
