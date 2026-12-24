import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'

const m = vi.hoisted(() => ({
  listMyRequests: vi.fn(), sitesInApp: vi.fn(), getRequest: vi.fn(), asksManager: vi.fn(), getPlans: vi.fn(), thumbnail: vi.fn(), sendSiteRequest: vi.fn(), replacePhoto: vi.fn(), withdrawRequest: vi.fn(async (..._a: unknown[]) => {}), listMySites: vi.fn(), requestPhoto: vi.fn(),
}))
vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => ({ profile: { id: 'u1', is_admin: false } }) }))
vi.mock('../data/siteAdmin.ts', () => ({ listMySites: m.listMySites }))
vi.mock('../data/subscriptions.ts', () => ({ getPlans: m.getPlans }))
const paid = vi.hoisted(() => ({ value: null as null | { asked: Map<string, string>; want: (plan: string) => Promise<void>; drop?: (plan: string) => Promise<void> } }))
vi.mock('../auth/usePaid.ts', () => ({ usePaid: () => paid.value }))
vi.mock('../data/siteRequests.ts', () => ({ MAX_REQUEST_PHOTOS: 6, listMyRequests: m.listMyRequests, sitesInApp: m.sitesInApp, getRequest: m.getRequest, asksManager: m.asksManager, sendSiteRequest: m.sendSiteRequest, replacePhoto: m.replacePhoto, withdrawRequest: m.withdrawRequest }))
vi.mock('../lib/image/requestPhoto.ts', () => ({ requestPhoto: m.requestPhoto, thumbnail: m.thumbnail }))
vi.mock('../admin/SiteMap.tsx', () => ({ default: ({ onPick }: { onPick: (p: { lat: number; lng: number }) => void }) => <button type="button" onClick={() => onPick({ lat: 1, lng: 2 })}>Mapa</button> }))
vi.mock('../ui/TabBar.tsx', () => ({ TabBar: () => null }))
const { MySitePage } = await import('./MySitePage.tsx')

const Where = () => <output data-testid="ruta">{useLocation().pathname}</output>
const open = (path = '/mi-rocodromo') => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes><Route path="/mi-rocodromo/:id?" element={<MySitePage />} /><Route path="/admin/paredes/:id" element={<p>Mi carpeta</p>} /></Routes><Where />
  </MemoryRouter>,
)
const photo = (n: number, issue: string | null = null) => ({ path: `u1/r1/${n}.jpg`, position: n, issue, url: `https://f.test/${n}` })
const request = (over: object = {}) => ({
  id: 'r1', siteId: 's1', userId: 'u1', name: 'Roco nuevo', kind: 'rocodromo', state: 'pendiente', note: null,
  createdAt: '2026-12-23T10:00:00Z', decidedAt: null, runsIt: false, photos: [photo(1), photo(2), photo(3)], ...over,
})
const row = (id: string, state: string, over: object = {}) => ({ id, siteId: `s-${id}`, name: `Roco ${id}`, state, note: null, createdAt: '2026-12-23T10:00:00Z', thumb: null, bad: [], inApp: false, ...over })
const jpg = (name: string) => new File(['x'], name, { type: 'image/jpeg' })

beforeEach(() => {
  vi.clearAllMocks()
  URL.createObjectURL = () => 'blob:x'
  URL.revokeObjectURL = () => {}
  paid.value = null
  m.listMySites.mockResolvedValue([])
  m.listMyRequests.mockResolvedValue([])
  m.getRequest.mockResolvedValue(null)
  m.sitesInApp.mockResolvedValue(new Set())
  m.asksManager.mockResolvedValue(false)
  m.getPlans.mockResolvedValue(['basica'])
  m.thumbnail.mockResolvedValue('data:image/jpeg;base64,AA')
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
    m.listMyRequests.mockResolvedValue([row('1', 'pendiente')])
    await user.click(send)
    expect(m.sendSiteRequest).toHaveBeenCalledWith(expect.objectContaining({
      userId: 'u1', name: 'Roco nuevo', kind: 'rocodromo', lat: 1, lng: 2, runsIt: false, thumb: 'data:image/jpeg;base64,AA', photos: [expect.anything(), expect.anything()],
    }))
    expect(await screen.findByRole('heading', { name: 'Rocódromos pedidos' })).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'En revisión' })).toBeInTheDocument()
  })

  test('sin haber pedido ninguno, se llega directamente al formulario', async () => {
    open()
    expect(await screen.findByRole('heading', { name: 'Pedir un rocódromo' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Perfil' })).toHaveAttribute('href', '/perfil')
    // La pregunta está apagada: no se hace
    expect(screen.queryByRole('switch')).toBeNull()
  })

  test('con alguno pedido, el formulario tiene su dirección y al enviar vuelve a la lista', async () => {
    m.listMyRequests.mockResolvedValue([row('1', 'pendiente')])
    const user = userEvent.setup()
    open('/mi-rocodromo/nuevo')
    await user.type(await screen.findByLabelText('Nombre'), 'El segundo')
    expect(screen.getByRole('link', { name: 'Pedidos' })).toHaveAttribute('href', '/mi-rocodromo')
    await user.click(await screen.findByRole('button', { name: 'Mapa' }))
    await user.upload(screen.getByLabelText('Añadir fotos'), jpg('a.jpg'))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Enviar a revisión' })).toBeEnabled())
    await user.click(screen.getByRole('button', { name: 'Enviar a revisión' }))
    await waitFor(() => expect(screen.getByTestId('ruta')).toHaveTextContent(/^\/mi-rocodromo$/))
    expect(await screen.findByRole('heading', { name: 'Rocódromos pedidos' })).toBeInTheDocument()
  })

  test('con la pregunta encendida se dice si lo lleva; apagada de entrada', async () => {
    m.asksManager.mockResolvedValue(true)
    const user = userEvent.setup()
    open()
    const mine = await screen.findByRole('switch', { name: '¿Lo llevas tú?' })
    expect(mine).not.toBeChecked()
    await user.click(mine)
    await user.type(screen.getByLabelText('Nombre'), 'El mío')
    await user.click(await screen.findByRole('button', { name: 'Mapa' }))
    await user.upload(screen.getByLabelText('Añadir fotos'), jpg('a.jpg'))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Enviar a revisión' })).toBeEnabled())
    await user.click(screen.getByRole('button', { name: 'Enviar a revisión' }))
    expect(m.sendSiteRequest).toHaveBeenCalledWith(expect.objectContaining({ runsIt: true }))
  })

  describe('con las cuentas de pago activadas', () => {
    const TITLE = '¿Quieres gestionar tú los futuros cambios del rocódromo?'
    const want = vi.fn(async (_plan: string) => {})
    beforeEach(() => { want.mockReset(); paid.value = { asked: new Map(), want } })

    test('avisa de que para gestionarlo hace falta el plan, y se pide ahí mismo', async () => {
      const user = userEvent.setup()
      const { rerender } = open()
      expect(await screen.findByText(TITLE)).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Ver qué incluye' }))
      const sheet = screen.getByRole('dialog', { name: 'Administrador de sitio' })
      expect(sheet).toHaveTextContent('Códigos y carteles')
      want.mockRejectedValueOnce(new Error('No se pudo pedir. Vuelve a intentarlo'))
      await user.click(within(sheet).getByRole('button', { name: 'Quiero este plan' }))
      expect(await within(sheet).findByRole('alert')).toHaveTextContent('No se pudo pedir')
      await user.click(within(sheet).getByRole('button', { name: 'Quiero este plan' }))
      expect(want).toHaveBeenLastCalledWith('sitio')
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      paid.value = { asked: new Map([['sitio', '2026-12-24T10:00:00Z']]), want }
      rerender(<MemoryRouter initialEntries={['/mi-rocodromo']}><Routes><Route path="/mi-rocodromo/:id?" element={<MySitePage />} /></Routes></MemoryRouter>)
      expect(await screen.findByText(/Pediste el plan el 24 dic/)).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Ver qué incluye' })).toBeNull()
    })

    test('a quien ya es administrador de sitio no se le dice nada', async () => {
      m.getPlans.mockResolvedValue(['basica', 'sitio'])
      open()
      expect(await screen.findByLabelText('Nombre')).toBeInTheDocument()
      expect(screen.queryByText(TITLE)).toBeNull()
    })

    test('si se pregunta quién lo lleva, solo sale a quien dice que sí', async () => {
      m.asksManager.mockResolvedValue(true)
      const user = userEvent.setup()
      open()
      const mine = await screen.findByRole('switch', { name: '¿Lo llevas tú?' })
      expect(screen.queryByRole('button', { name: 'Ver qué incluye' })).toBeNull()
      await user.click(mine)
      expect(screen.getByText('Para gestionarlo te falta el plan')).toBeInTheDocument()
    })

    test('quien ya lo lleva y no tiene el plan lo puede pedir', async () => {
      m.listMySites.mockResolvedValue([{ id: 's1', name: 'Roco nuevo', active: false }])
      m.getRequest.mockResolvedValue(request({ state: 'aprobado' }))
      open('/mi-rocodromo/r1')
      expect(await screen.findByText('Para gestionarlo te falta el plan')).toBeInTheDocument()
      expect(screen.queryByText('Ya casi está')).toBeNull()
    })

    test('sin la Básica, se pide desde la suscripción', async () => {
      m.getPlans.mockResolvedValue([])
      open()
      expect(await screen.findByText('Pídela desde tu suscripción.')).toBeInTheDocument()
      expect(screen.queryByText(/no cuesta nada/)).toBeNull()
    })
  })

  test('apagadas, no se nombra ningún plan', async () => {
    open()
    expect(await screen.findByLabelText('Nombre')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ver qué incluye' })).toBeNull()
    expect(screen.queryByText(/plan/)).toBeNull()
  })

  test('si no se sabe si hay que preguntar, se puede pedir igual', async () => {
    m.asksManager.mockRejectedValue(new Error('red'))
    open()
    expect(await screen.findByLabelText('Nombre')).toBeInTheDocument()
    expect(screen.queryByRole('switch')).toBeNull()
  })

  test('sin la Básica no se pide, pero lo pedido se sigue viendo', async () => {
    m.getPlans.mockResolvedValue([])
    const { unmount } = open()
    expect(await screen.findByText('Hace falta la Básica')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver mi suscripción' })).toHaveAttribute('href', '/perfil/cuenta')
    expect(screen.queryByLabelText('Nombre')).toBeNull()
    unmount()
    m.listMyRequests.mockResolvedValue([row('1', 'pendiente')])
    open()
    expect(await screen.findByRole('link', { name: /Roco 1/ })).toBeInTheDocument()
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

describe('la lista', () => {
  test('cada solicitud en su apartado, con lo que le pasa', async () => {
    m.listMySites.mockResolvedValue([{ id: 's-mio', name: 'Roco mio', active: true }])
    m.listMyRequests.mockResolvedValue([
      row('1', 'pendiente', { thumb: 'data:image/jpeg;base64,AA' }),
      row('2', 'cambios', { bad: [3] }), row('3', 'cambios', { bad: [1, 2] }),
      row('4', 'aprobado', { inApp: true }), row('5', 'aprobado'), row('6', 'aprobado', { siteId: null }), row('mio', 'aprobado', { inApp: true }),
      row('7', 'rechazado', { siteId: null, note: 'Está cerrado' }),
    ])
    open()
    const rows = async (name: string) => within(await screen.findByRole('list', { name })).getAllByRole('link').map((a) => `${a.textContent} → ${a.getAttribute('href')}`)
    expect(await rows('Te toca a ti')).toEqual(['Roco 2La foto 3 no sirve → /mi-rocodromo/2', 'Roco 3Las fotos 1 y 2 no sirven → /mi-rocodromo/3'])
    expect(await rows('En revisión')).toEqual(['Roco 1Enviado el 23 dic → /mi-rocodromo/1'])
    expect(await rows('Aprobados')).toEqual([
      'Roco 4Ya está en la app → /mi-rocodromo/4', 'Roco 5Falta montar su pared → /mi-rocodromo/5', 'Roco 6Ya no está en la app → /mi-rocodromo/6', 'Roco mioLo llevas tú → /admin/paredes/s-mio',
    ])
    expect(await rows('No aprobados')).toEqual(['Roco 7Está cerrado → /mi-rocodromo/7'])
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Te toca a ti 2', 'En revisión 1', 'Aprobados 4', 'No aprobados 1'])
    expect(document.querySelectorAll('main img')).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'Pedir otro rocódromo' })).toHaveAttribute('href', '/mi-rocodromo/nuevo')
  })

  test('los apartados vacíos no salen', async () => {
    m.listMyRequests.mockResolvedValue([row('1', 'pendiente')])
    open()
    expect(await screen.findByRole('list', { name: 'En revisión' })).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(1)
  })

  test('sin conexión no enseña el formulario vacío: deja reintentar', async () => {
    m.listMyRequests.mockRejectedValueOnce(new Error('No se pudieron cargar tus solicitudes'))
    const user = userEvent.setup()
    open()
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron cargar tus solicitudes')
    expect(screen.queryByLabelText('Nombre')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByLabelText('Nombre')).toBeInTheDocument()
  })
})

describe('una solicitud', () => {
  const lanes = async () => within(await screen.findByRole('list', { name: 'Cómo va' })).getAllByRole('listitem').map((li) => li.textContent)

  test('en revisión: cómo va, sus fotos y retirarla', async () => {
    m.getRequest.mockResolvedValue(request())
    const user = userEvent.setup()
    open('/mi-rocodromo/r1')
    expect(await lanes()).toEqual(['Tu solicitudEstamos mirando el sitio y las fotosEn revisión'])
    expect(m.getRequest).toHaveBeenCalledWith('r1')
    expect(screen.getByRole('link', { name: 'Pedidos' })).toHaveAttribute('href', '/mi-rocodromo')
    expect(screen.getByRole('heading', { name: 'Roco nuevo' })).toBeInTheDocument()
    expect(screen.getByText('Rocódromo · enviado el 23 dic')).toBeInTheDocument()
    expect(screen.getAllByRole('img', { name: /^Foto/ })).toHaveLength(3)
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    await user.click(screen.getByRole('button', { name: 'Retirar solicitud' }))
    expect(m.withdrawRequest).toHaveBeenCalledWith('r1')
    await waitFor(() => expect(screen.getByTestId('ruta')).toHaveTextContent(/^\/mi-rocodromo$/))
  })

  test('otras fotos: dice cuál y por qué, y se cambia solo esa', async () => {
    m.getRequest.mockResolvedValue(request({ state: 'cambios', note: 'Hazla de día', photos: [photo(1), photo(2), photo(3, 'Movida')] }))
    m.replacePhoto.mockResolvedValue(undefined)
    const user = userEvent.setup()
    open('/mi-rocodromo/r1')
    expect(await lanes()).toEqual(['Tu solicitudHacen falta otras fotosTe toca a ti'])
    expect(screen.getByText('La foto 3 no sirve')).toBeInTheDocument()
    expect(screen.getByText('Sale movida. Hazla de día.')).toBeInTheDocument()
    m.getRequest.mockResolvedValue(request())
    await user.upload(screen.getByLabelText('Cambiar la foto 3'), jpg('nueva.jpg'))
    expect(m.replacePhoto).toHaveBeenCalledWith(expect.objectContaining({ id: 'r1' }), 'u1/r1/3.jpg', expect.any(Blob))
    expect(await screen.findByText('En revisión')).toBeInTheDocument()
  })

  test('aprobada y lo lleva el administrador: espera su pared, sin hablar de suscripciones', async () => {
    m.getRequest.mockResolvedValue(request({ state: 'aprobado', decidedAt: '2026-12-26T10:00:00Z' }))
    open('/mi-rocodromo/r1')
    expect(await lanes()).toEqual(['Tu solicitudSitio y fotos correctosAprobada'])
    expect(screen.getByText('Rocódromo · aprobado el 26 dic')).toBeInTheDocument()
    expect(screen.getByText('Ya casi está')).toBeInTheDocument()
    expect(screen.getByText('Aparecerá en la app cuando su primera pared esté montada.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Retirar solicitud' })).toBeNull()
  })

  test('aprobada con su pared: ya está; y si el sitio se borró, lo dice', async () => {
    m.getRequest.mockResolvedValue(request({ state: 'aprobado' }))
    m.sitesInApp.mockResolvedValue(new Set(['s1']))
    const { unmount } = open('/mi-rocodromo/r1')
    expect(await screen.findByText('Ya está en la app')).toBeInTheDocument()
    unmount()
    m.getRequest.mockResolvedValue(request({ state: 'aprobado', siteId: null }))
    open('/mi-rocodromo/r1')
    expect(await screen.findByText('Ya no está en la app')).toBeInTheDocument()
    expect(screen.queryByText('Ya casi está')).toBeNull()
  })

  test('quien dice que lo lleva ve también el carril de la suscripción', async () => {
    m.getRequest.mockResolvedValue(request({ runsIt: true }))
    m.asksManager.mockResolvedValue(true)
    const { unmount } = open('/mi-rocodromo/r1')
    expect(await lanes()).toEqual(['Tu solicitudEstamos mirando el sitio y las fotosEn revisión', 'Tu suscripciónLa de administrador va aparteSin activar'])
    unmount()
    // Con la pregunta apagada ya no será suyo
    m.asksManager.mockResolvedValue(false)
    open('/mi-rocodromo/r1')
    expect(await lanes()).toHaveLength(1)
  })

  test('lo lleva y falta la suscripción: también quien entró con un enlace, sin haberlo pedido', async () => {
    m.listMySites.mockResolvedValue([{ id: 's1', name: 'Roco nuevo', active: false }])
    m.getRequest.mockResolvedValue(request({ state: 'aprobado', decidedAt: '2026-12-26T10:00:00Z', runsIt: true }))
    const { unmount } = open('/mi-rocodromo/r1')
    const both = ['Tu solicitudSitio y fotos correctosAprobada', 'Tu suscripciónLa de administrador va aparteFalta']
    expect(await lanes()).toEqual(both)
    expect(screen.getByText(/Cuando se active tu suscripción de administrador podrás crear las paredes/)).toBeInTheDocument()
    unmount()
    m.getRequest.mockResolvedValue(null)
    open('/mi-rocodromo/s1')
    expect(await lanes()).toEqual(['Tu rocódromoSitio y fotos correctosAprobado', both[1]])
    expect(screen.getByRole('heading', { name: 'Roco nuevo' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Perfil' })).toBeInTheDocument()
  })

  test('sin aprobar: el motivo, y se puede pedir otra vez', async () => {
    m.getRequest.mockResolvedValue(request({ state: 'rechazado', siteId: null, note: 'Es un muro particular', photos: [] }))
    open('/mi-rocodromo/r1')
    expect(await screen.findByText('Es un muro particular')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Pedir otra vez' })).toHaveAttribute('href', '/mi-rocodromo/nuevo')
  })

  test('con todo en marcha va a su carpeta', async () => {
    m.listMySites.mockResolvedValue([{ id: 's1', name: 'Roco nuevo', active: true }])
    m.getRequest.mockResolvedValue(request({ state: 'aprobado', runsIt: true }))
    open('/mi-rocodromo/r1')
    expect(await screen.findByText('Mi carpeta')).toBeInTheDocument()
  })

  test('la de otra persona, o una que ya no está, no se enseña', async () => {
    m.getRequest.mockResolvedValue(request({ userId: 'otra' }))
    open('/mi-rocodromo/r1')
    expect(await screen.findByText('Esta solicitud ya no está.')).toBeInTheDocument()
    expect(screen.queryByText('Roco nuevo')).toBeNull()
  })
})
