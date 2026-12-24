import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const m = vi.hoisted(() => ({ guestWall: vi.fn(), guestPhotos: vi.fn(), guestLockedSites: vi.fn() }))
const sites = vi.hoisted(() => ({ listSites: vi.fn() }))
vi.mock('../data/guest.ts', () => m)
vi.mock('../data/sites.ts', () => sites)
vi.mock('../admin/SiteMap.tsx', () => ({ default: ({ markers }: { markers: { label: string; onTap: () => void }[] }) => <div>{markers.map((x) => <button key={x.label} type="button" onClick={x.onTap}>Punto {x.label}</button>)}</div> }))
vi.mock('../data/wallsApi.ts', () => ({ panelImageUrl: () => 'blob:x', listPublishedWalls: vi.fn(), loadVersion: vi.fn() }))
vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => ({ profile: null, session: null, loading: false }) }))
vi.mock('../wall/WallViewer.tsx', () => ({ WallViewer: (p: { roles: Record<string, string> }) => <div>Muro con {Object.keys(p.roles).length} presas marcadas</div> }))

const photo = vi.hoisted(() => vi.fn(async (): Promise<string | null> => '654321'))
vi.mock('../sites/qr.ts', () => ({ codeFromPhoto: photo }))

const { GuestHome } = await import('./GuestHome.tsx')
const { MemoryRouter } = await import('react-router')

const problem = (id: string, name: string, roles: object) => ({
  id, name, roles, setterName: 'Bea', setter_id: 's', version_id: 'v', setter_grade: 10, consensus_grade: null, avg_stars: null, repeats: 0,
  feet_rule: 'free', no_sharing: false, is_draft: false, description: '', parent_id: null, created_at: id === 'a' ? '2026-02-01' : '2026-01-01',
})
const wall = { version: { id: 'v', name: 'P', site_id: 's' }, panels: [], holds: [] }
const open = () => { render(<MemoryRouter><GuestHome /></MemoryRouter>) }
const site = (id: string, name: string, extra: object = {}) => ({ id, name, kind: 'rocodromo', is_private: false, lat: 43, lng: -3, status: 'aprobado', group_id: null, ...extra })
beforeEach(() => { localStorage.clear(); m.guestLockedSites.mockResolvedValue([]); m.guestPhotos.mockResolvedValue({ s1: 'https://fotos.invalid/s1.jpg' }); sites.listSites.mockResolvedValue([site('s1', 'Muro Norte'), site('s3', 'Sin mapa', { lat: null, lng: null })]) })

test('sin cuenta es la misma pantalla, con su ficha, y se pasa de un bloque a otro', async () => {
  const user = userEvent.setup()
  localStorage.setItem('sitio-actual', 's1')
  m.guestWall.mockResolvedValue({ site: 'Muro Norte', wall, problems: [problem('a', 'Uno', { h1: 'start' }), problem('b', 'Dos', { h1: 'start', h2: 'top' })] })
  open()
  expect(await screen.findByText(/Uno/)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Bloque siguiente' }))
  expect(screen.getByText(/Dos/)).toBeInTheDocument()
  expect(screen.getByText('Muro con 2 presas marcadas')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Más opciones de bloques' }))
  expect(screen.getByRole('link', { name: 'Crear cuenta' })).toHaveAttribute('href', '/login?crear=1')
  expect(screen.getByRole('list', { name: 'Bloques de muestra' }).children).toHaveLength(2)
  expect(screen.getByRole('link', { name: '¡Hecho!' })).toHaveAttribute('href', expect.stringMatching(/^\/login/))
  expect(screen.getByRole('heading', { level: 2 }).querySelector('a')).toHaveAttribute('href', expect.stringMatching(/^\/login/))
})

test('sin sitio elegido, lo primero es el mapa con los sitios públicos; al tocar uno se ve su muestra', async () => {
  const user = userEvent.setup()
  m.guestWall.mockResolvedValue({ site: 'Muro Norte', wall, problems: [problem('a', 'Uno', { h1: 'start' })] })
  open()
  expect(await screen.findByRole('heading', { name: '¿Dónde escalamos hoy?' })).toBeInTheDocument()
  // Solo públicos y con ubicación: un único punto en el mapa, elegido de entrada
  expect(await screen.findAllByRole('button', { name: /^Punto / })).toHaveLength(1)
  const ficha = await screen.findByRole('button', { name: /Muro Norte.*Ver bloques/ })
  // La foto de su pared de fondo
  await waitFor(() => expect(ficha.style.backgroundImage).toContain('s1.jpg'))
  await user.click(ficha)
  expect(await screen.findByText(/Uno/)).toBeInTheDocument()
  expect(m.guestWall).toHaveBeenCalledWith('s1')
  expect(localStorage.getItem('sitio-actual')).toBe('s1')
  // El nombre del sitio devuelve al mapa
  await user.click(screen.getByRole('button', { name: 'Rocódromo: Muro Norte. Cambiar' }))
  expect(await screen.findByRole('heading', { name: '¿Dónde escalamos hoy?' })).toBeInTheDocument()
})

test('con varios sitios públicos hay tira para deslizar, con el más cercano elegido; con uno solo, sin aviso', async () => {
  const scrollTo = vi.fn()
  Element.prototype.scrollTo = scrollTo as never
  vi.useFakeTimers({ shouldAdvanceTime: true })
  sites.listSites.mockResolvedValue([site('s1', 'Uno'), site('s2', 'Dos')])
  open()
  await screen.findAllByRole('button', { name: /Ver bloques/ })
  await vi.advanceTimersByTimeAsync(2000)
  expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ left: 72 }))
  expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ left: 0 }))
  vi.useRealTimers()
})

test('con un solo sitio público la tira no se mueve', async () => {
  const scrollTo = vi.fn()
  Element.prototype.scrollTo = scrollTo as never
  vi.useFakeTimers({ shouldAdvanceTime: true })
  open()
  await screen.findAllByRole('button', { name: /Ver bloques/ })
  await vi.advanceTimersByTimeAsync(2000)
  expect(scrollTo).not.toHaveBeenCalled()
  vi.useRealTimers()
})

test('un sitio que ya no tiene pared pública devuelve al mapa con un aviso', async () => {
  localStorage.setItem('sitio-actual', 'viejo')
  m.guestWall.mockResolvedValue(null)
  open()
  expect(await screen.findByText('Ese sitio ya no tiene una pared pública. Elige otro.')).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: '¿Dónde escalamos hoy?' })).toBeInTheDocument()
})

test('sin ningún sitio público lo dice', async () => {
  sites.listSites.mockResolvedValue([])
  open()
  expect(await screen.findByText('Todavía no hay ningún rocódromo público.')).toBeInTheDocument()
})

test('los sitios privados salen bloqueados: no dejan entrar y avisan de dónde sacar el código', async () => {
  const user = userEvent.setup()
  m.guestLockedSites.mockResolvedValue([{ id: 's9', name: 'Muro cerrado', kind: 'rocodromo', lat: 43.2, lng: -2.9 }])
  open()
  await user.click(await screen.findByRole('button', { name: /^Muro cerrado/ }))
  expect(screen.getByRole('dialog', { name: /Muro cerrado te está esperando/ })).toHaveTextContent('cartel de su pared')
  expect(m.guestWall).not.toHaveBeenCalled()
})

const crear = '/login?crear=1&volver=%2Frocodromo%3Fcodigo%3D654321'

test('sin cuenta se puede poner el código de una pared: dice que hace falta la cuenta gratuita y lo guarda para después', async () => {
  const user = userEvent.setup()
  open()
  await user.click(await screen.findByRole('button', { name: /Tengo un código/ }))
  await user.type(screen.getByLabelText('Código de la pared'), '654321')
  await user.click(screen.getByRole('button', { name: 'Entrar' }))
  expect(await screen.findByRole('dialog', { name: 'Te falta la cuenta' })).toHaveTextContent(/necesitas una cuenta gratuita/)
  expect(screen.getByRole('link', { name: 'Crear cuenta gratis' })).toHaveAttribute('href', crear)
  expect(screen.getByRole('link', { name: 'Ya tengo cuenta' })).toHaveAttribute('href', '/login?volver=%2Frocodromo%3Fcodigo%3D654321')
})

test('sin cuenta también vale la foto del QR, y si no se lee lo dice', async () => {
  const user = userEvent.setup()
  photo.mockResolvedValueOnce(null)
  open()
  await user.click(await screen.findByRole('button', { name: /Tengo un código/ }))
  await user.upload(screen.getByLabelText('Foto del QR'), new File(['x'], 'qr.jpg', { type: 'image/jpeg' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('No se lee el QR')
  await user.upload(screen.getByLabelText('Foto del QR'), new File(['x'], 'qr.jpg', { type: 'image/jpeg' }))
  expect(await screen.findByRole('link', { name: 'Crear cuenta gratis' })).toHaveAttribute('href', crear)
})

test('desde un sitio bloqueado se pasa a poner su código', async () => {
  const user = userEvent.setup()
  m.guestLockedSites.mockResolvedValue([{ id: 's9', name: 'Muro cerrado', kind: 'rocodromo', lat: 43.2, lng: -2.9 }])
  open()
  await user.click(await screen.findByRole('button', { name: /^Muro cerrado/ }))
  await user.click(screen.getByRole('button', { name: 'Ya tengo el código' }))
  expect(screen.getByRole('dialog', { name: 'Código de Muro cerrado' })).toBeInTheDocument()
})
