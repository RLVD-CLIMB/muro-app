import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import type { ProblemListItem } from '../data/problems.ts'
import type { Panel, WallData } from '../data/walls.ts'

const m = vi.hoisted(() => ({
  loadVersion: vi.fn(),
  listMyDrafts: vi.fn(),
  listPublishedWalls: vi.fn(),
  listProblems: vi.fn(),
  myAscentIds: vi.fn(async (_u: string) => new Set<string>()),
  deleteProblem: vi.fn(async (_id: string) => {}),
  problemRepeats: vi.fn(async (_id: string) => 12),
  signOut: vi.fn(),
  profile: null as null | { id: string; display_name: string; is_admin: boolean },
  /** Con cuenta pero sin haberse unido al grupo */
  unjoined: false,
}))
const f = vi.hoisted(() => ({
  listFolders: vi.fn(), createFolder: vi.fn(), createFavorites: vi.fn(), renameFolder: vi.fn(),
  deleteFolder: vi.fn(), addToFolder: vi.fn(), removeFromFolder: vi.fn(),
}))
vi.mock('../data/folders.ts', async (original) => ({ ...(await original<object>()), ...f }))
vi.mock('../data/wallsApi.ts', () => ({ loadVersion: m.loadVersion, listPublishedWalls: m.listPublishedWalls, panelImageUrl: () => 'blob:x' }))
vi.mock('../data/problems.ts', () => ({
  listProblems: m.listProblems, myAscentIds: m.myAscentIds, deleteProblem: m.deleteProblem,
  listMyDrafts: m.listMyDrafts,
  problemRepeats: m.problemRepeats,
}))
vi.mock('../auth/AuthProvider.tsx', () => ({
  useAuth: () => ({ profile: m.profile, session: m.profile ? {} : m.unjoined ? {} : null, loading: false, signOut: m.signOut }),
}))

const { HomePage } = await import('./HomePage.tsx')

const panel: Panel = {
  id: 'p1', version_id: 'v1', position: 1, name: 'Frontal', angle_deg: 0, image_path: 'x',
  width_px: 1000, height_px: 1000, grid_cols: 10, grid_rows: 10, px_per_step: 100,
  outline: [], offset_x: 0, offset_y: 0,
}
const wall: WallData = {
  version: { id: 'v1', name: 'Noviembre', created_at: '', published_at: '2026-11-01', is_active: true },
  panels: [panel],
  holds: [{ id: 'h1', panelId: 'p1', kind: 'hold', shape: { type: 'ellipse', cx: 100, cy: 100, rx: 20, ry: 20, rot: 0 } }],
}
const problem = (over: Partial<ProblemListItem>): ProblemListItem => ({
  id: 'x', name: 'X', version_id: 'v1', setter_id: 'u9', setter_grade: 10, consensus_grade: null,
  avg_stars: null, repeats: 0, description: '', feet_rule: 'marked', no_sharing: false, is_draft: false,
  created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z', roles: { h1: 'start' }, setterName: 'Ana',
  ...over,
})
// Orden "recientes": Travesía, Techo
const rows = [
  problem({ id: 'a', name: 'Travesía', avg_stars: 4.2, repeats: 12, created_at: '2026-03-01T00:00:00Z' }),
  problem({ id: 'b', name: 'Techo', setter_grade: 4, created_at: '2026-02-01T00:00:00Z' }),
  problem({ id: 'd', name: 'A medias', is_draft: true, setter_id: 'u1', created_at: '2026-04-01T00:00:00Z' }),
]

const old = problem({ id: 'z', name: 'Diedro', version_id: 'v0', repeats: 2, created_at: '2025-01-01T00:00:00Z' })

function Where() {
  const loc = useLocation()
  return <output data-testid="ruta">{loc.pathname + loc.search}</output>
}
function renderAt(path = '/') {
  return render(<MemoryRouter initialEntries={[path]}><HomePage /><Where /></MemoryRouter>)
}
const title = () => screen.getByRole('heading', { level: 2 })
const ruta = () => screen.getByTestId('ruta').textContent
const found = (name: RegExp) => screen.findByRole('heading', { level: 2, name })
const button = (name: string | RegExp) => screen.getByRole('button', { name })
/** Abre la tarjeta y, si se pide, uno de sus apartados */
async function openCard(user: ReturnType<typeof userEvent.setup>, pane?: 'Filtros' | 'Lista') {
  swipeCard('up')
  if (pane) await user.click(button(pane))
}
/** Arrastra la ficha del bloque hacia arriba o hacia abajo */
function swipeCard(to: 'up' | 'down') {
  const grip = screen.getByRole('button', { name: /Más opciones de bloques|Bajar la tarjeta/ })
  fireEvent.pointerDown(grip, { clientX: 100, clientY: 300 })
  fireEvent.pointerUp(grip, { clientX: 100, clientY: to === 'up' ? 240 : 360 })
}
const listed = () => within(screen.getByRole('list', { name: 'Bloques' })).getAllByRole('button').map((b) => b.querySelector('strong')!.textContent)

beforeEach(() => {
  f.listFolders.mockResolvedValue([])
  vi.clearAllMocks()
  m.profile = null
  m.listPublishedWalls.mockResolvedValue([{ id: 'v1', name: 'Noviembre', is_active: true }, { id: 'v0', name: 'Marzo', is_active: false }])
  m.loadVersion.mockImplementation(async (id: string) => ({ ...wall, version: { ...wall.version, id, is_active: id === 'v1' } }))
  m.listProblems.mockImplementation(async (id: string) => (id === 'v1' ? rows : [old]))
  m.myAscentIds.mockResolvedValue(new Set())
  m.problemRepeats.mockResolvedValue(12)
})
afterEach(() => vi.restoreAllMocks())

test('la tarjeta cerrada resume el bloque, el muro está en foco y las pestañas son cuatro', async () => {
  const { container } = renderAt()
  await found(/Travesía/)
  expect(container.querySelector('.problem-title')).toHaveTextContent(/★ 4\.2 · 12 rep/)
  await vi.waitFor(() => expect(container.querySelector('.wall-viewer')).toBeInTheDocument())
  expect(screen.getAllByRole('link').map((a) => a.getAttribute('aria-label') ?? a.textContent)).toEqual(['Entrar', 'Información', '¡Hecho!', 'Guardar', 'Bloques', 'Crear', 'Comunidad', 'Entreno'])
  // En la ficha son solo iconos
  expect(screen.getByRole('link', { name: 'Información' }).textContent).toBe('')
  expect(screen.getByRole('link', { name: '¡Hecho!' })).toHaveTextContent('¡Hecho!')
  expect(screen.queryByRole('button', { name: 'Filtros' })).not.toBeInTheDocument()
})

test('arriba, fijos, el nombre de la app y el de quien está dentro; el muro se apoya abajo', async () => {
  m.profile = { id: 'u1', display_name: 'Yo', is_admin: false }
  const { container } = renderAt()
  await vi.waitFor(() => expect(container.querySelector('.wall-svg')).toBeInTheDocument())
  expect(screen.getByRole('heading', { level: 1, name: 'Spraywall' })).toBeVisible()
  expect(screen.getByRole('link', { name: 'Perfil' })).toHaveAttribute('href', '/perfil')
  expect(screen.getByRole('link', { name: 'Perfil' })).toHaveTextContent('YO')
  expect(container.querySelector('.wall-svg')).toHaveAttribute('preserveAspectRatio', 'xMidYMax meet')
})

test('con el dedo, un toque no abre la tarjeta: hay que arrastrarla (o usar el teclado)', async () => {
  const user = userEvent.setup()
  renderAt()
  await found(/Travesía/)
  await user.pointer({ keys: '[TouchA]', target: button('Más opciones de bloques') })
  await user.pointer({ keys: '[TouchA]', target: title() })
  expect(screen.queryByRole('button', { name: 'Filtros' })).not.toBeInTheDocument()
  button('Más opciones de bloques').focus()
  await user.keyboard('{Enter}')
  expect(button('Filtros')).toBeInTheDocument()
})

test('con el ratón, un clic en la tarjeta o en el asa la abre y la cierra; en sus botones, no', async () => {
  const user = userEvent.setup()
  renderAt()
  await found(/Travesía/)
  await user.click(button('Bloque siguiente'))
  expect(screen.queryByRole('button', { name: 'Filtros' })).not.toBeInTheDocument()
  await user.click(title())
  expect(button('Filtros')).toBeInTheDocument()
  await user.click(title())
  expect(screen.queryByRole('button', { name: 'Filtros' })).not.toBeInTheDocument()
  await user.click(button('Más opciones de bloques'))
  expect(button('Filtros')).toBeInTheDocument()
})

test('un segundo arrastre hacia arriba abre Filtros; el botón sigue funcionando', async () => {
  const user = userEvent.setup()
  renderAt()
  await found(/Travesía/)
  const filters = () => screen.queryByRole('group', { name: 'Pared' })
  swipeCard('up')
  expect(button('Filtros')).toHaveAttribute('aria-pressed', 'false')
  expect(filters()).not.toBeInTheDocument()
  swipeCard('up')
  expect(button('Filtros')).toHaveAttribute('aria-pressed', 'true')
  expect(filters()).toBeInTheDocument()
  swipeCard('up')
  expect(filters()).toBeInTheDocument()
  await user.click(button('Filtros'))
  expect(filters()).not.toBeInTheDocument()
  await user.click(button('Filtros'))
  expect(filters()).toBeInTheDocument()
  swipeCard('down')
  expect(screen.queryByRole('button', { name: 'Filtros' })).not.toBeInTheDocument()
})

test('el segundo arrastre vale también empezando en la fila de botones', async () => {
  renderAt()
  await found(/Travesía/)
  swipeCard('up')
  fireEvent.pointerDown(button('Aleatorio'), { clientX: 100, clientY: 300 })
  fireEvent.pointerUp(button('Aleatorio'), { clientX: 100, clientY: 240 })
  expect(screen.getByRole('group', { name: 'Pared' })).toBeInTheDocument()
})

test('arrastrar hacia arriba abre; hacia abajo o tocar el asa cierra', async () => {
  const user = userEvent.setup()
  renderAt()
  await found(/Travesía/)
  await openCard(user)
  expect(button('Filtros')).toBeInTheDocument()
  expect(button('Aleatorio')).toBeInTheDocument()
  expect(button('Lista')).toBeInTheDocument()
  await user.click(button('Bajar la tarjeta'))
  expect(screen.queryByRole('button', { name: 'Filtros' })).not.toBeInTheDocument()
  const drag = (from: number, to: number) => {
    fireEvent.pointerDown(title(), { clientX: 100, clientY: from })
    fireEvent.pointerUp(title(), { clientX: 100, clientY: to })
  }
  drag(300, 240)
  expect(button('Filtros')).toBeInTheDocument()
  drag(240, 300)
  expect(screen.queryByRole('button', { name: 'Filtros' })).not.toBeInTheDocument()
})

test('siguiente, anterior y deslizar recorren la lista, sin borradores', async () => {
  const user = userEvent.setup()
  m.profile = { id: 'u1', display_name: 'Yo', is_admin: false }
  renderAt()
  await found(/Travesía/)
  expect(button('Bloque anterior')).toBeDisabled()
  await user.click(button('Bloque siguiente'))
  expect(title()).toHaveTextContent('Techo')
  expect(button('Bloque siguiente')).toBeDisabled()
  fireEvent.pointerDown(title(), { clientX: 100, clientY: 10 })
  fireEvent.pointerUp(title(), { clientX: 200, clientY: 10 })
  expect(title()).toHaveTextContent('Travesía')
  fireEvent.pointerDown(title(), { clientX: 100, clientY: 10 })
  fireEvent.pointerUp(title(), { clientX: 70, clientY: 10 })
  expect(title()).toHaveTextContent('Travesía')
})

test('la lista elige un bloque, cierra la tarjeta y guarda la elección en la dirección', async () => {
  const user = userEvent.setup()
  renderAt()
  await found(/Travesía/)
  await openCard(user, 'Lista')
  expect(listed()).toEqual(['Travesía', 'Techo'])
  await user.click(within(screen.getByRole('list', { name: 'Bloques' })).getByRole('button', { name: /Techo/ }))
  expect(title()).toHaveTextContent('Techo')
  expect(ruta()).toBe('/?bloque=b')
  expect(screen.queryByRole('button', { name: 'Filtros' })).not.toBeInTheDocument()
})

test('marcar otra pared suma sus bloques, todos con miniatura; uno de una pared inactiva abre su ficha', async () => {
  const user = userEvent.setup()
  renderAt()
  await found(/Travesía/)
  expect(m.listProblems).toHaveBeenCalledTimes(1)
  await openCard(user, 'Filtros')
  const walls = screen.getByRole('group', { name: 'Pared' })
  expect(within(walls).getByRole('button', { name: 'Actual' })).toBeInTheDocument()
  await user.click(within(walls).getByRole('button', { name: 'Actual' }))
  expect(screen.getByRole('button', { name: 'Actual', pressed: true })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Marzo' }))
  expect(ruta()).toBe('/?paredes=v1%2Cv0')
  // El primer toque fuera solo cierra el menú
  await user.click(await screen.findByRole('button', { name: 'Lista' }))
  expect(screen.queryByRole('list', { name: 'Bloques' })).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Lista' }))
  await vi.waitFor(() => expect(listed()).toEqual(['Travesía', 'Techo', 'Diedro']))
  const items = within(screen.getByRole('list', { name: 'Bloques' })).getAllByRole('listitem')
  await vi.waitFor(() => expect(items.map((li) => li.querySelector('svg.thumb'))).not.toContain(null))
  await user.click(screen.getByRole('button', { name: /Diedro/ }))
  expect(ruta()).toBe('/bloques/z?paredes=v1%2Cv0')
})

test('un bloque de una pared inactiva, si llega por la dirección, sale con la etiqueta para volver y sin ¡Hecho!', async () => {
  const user = userEvent.setup()
  renderAt('/?paredes=v1%2Cv0&bloque=z')
  expect(await found(/Diedro/)).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: '¡Hecho!' })).not.toBeInTheDocument()
  await user.click(button('Marzo ✕'))
  expect(await found(/Travesía/)).toBeInTheDocument()
})

test('la última pared marcada no se puede desmarcar', async () => {
  const user = userEvent.setup()
  renderAt()
  await found(/Travesía/)
  await openCard(user, 'Filtros')
  const walls = screen.getByRole('group', { name: 'Pared' })
  await user.click(within(walls).getByRole('button', { name: 'Actual' }))
  await user.click(screen.getByRole('button', { name: 'Actual', pressed: true }))
  expect(ruta()).toBe('/')
  expect(title()).toHaveTextContent('Travesía')
})

test('Aleatorio baraja, cierra la tarjeta y al tocarlo otra vez vuelve al orden normal', async () => {
  const user = userEvent.setup()
  vi.spyOn(Math, 'random').mockReturnValue(0.5)
  renderAt('/?bloque=b')
  await found(/Techo/)
  await openCard(user)
  await user.click(button('Aleatorio'))
  expect(ruta()).toBe('/?azar=500000')
  expect(screen.queryByRole('button', { name: 'Lista' })).not.toBeInTheDocument()
  expect(button('Bloque anterior')).toBeDisabled()
  await openCard(user)
  expect(button('Aleatorio')).toHaveAttribute('aria-pressed', 'true')
  await user.click(button('Aleatorio'))
  expect(ruta()).toBe('/')
})

test('los filtros se aplican al muro y «Quitar filtros» conserva la pared', async () => {
  const user = userEvent.setup()
  renderAt('/?paredes=v0')
  await found(/Diedro/)
  await openCard(user, 'Filtros')
  await user.click(within(screen.getByRole('group', { name: 'Repeticiones' })).getByRole('button', { name: 'Cualquiera' }))
  await user.click(screen.getByRole('button', { name: '5 o más' }))
  expect(title).toThrow()
  expect(screen.getByText('Ningún bloque con esos filtros')).toBeInTheDocument()
  await user.click(button('Quitar filtros'))
  expect(ruta()).toBe('/?paredes=v0')
  expect(title()).toHaveTextContent('Diedro')
})

test('?ver=lista abre la lista directamente', async () => {
  renderAt('/?ver=lista')
  await found(/Travesía/)
  expect(listed()).toEqual(['Travesía', 'Techo'])
})

const me = { id: 'u1', display_name: 'Yo', is_admin: false }
const folder = (id: string, name: string, problemIds: string[] = [], isFavorites = false) => ({ id, name, isFavorites, problemIds })

test('Borradores lista todos los propios: se editan los de la pared actual y se borran todos', async () => {
  const user = userEvent.setup()
  m.profile = me
  m.listMyDrafts.mockResolvedValue([
    { id: 'd', name: 'A medias', editable: true, wallName: 'Noviembre' },
    { id: 'e', name: 'Antiguo', editable: false, wallName: 'Marzo' },
  ])
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true)
  renderAt('/?ver=lista&carpeta=borradores')
  const drafts = await screen.findByRole('list', { name: 'Tus borradores' })
  expect(m.listMyDrafts).toHaveBeenCalledWith('u1')
  expect(within(drafts).getByRole('link', { name: /A medias/ })).toHaveAttribute('href', '/bloques/d/editar')
  expect(within(drafts).queryByRole('link', { name: /Antiguo/ })).not.toBeInTheDocument()
  const [first] = within(drafts).getAllByRole('button', { name: 'Borrar borrador' })
  await user.click(first!)
  expect(confirm).toHaveBeenCalledWith('¿Borrar el borrador «A medias»? No se puede deshacer.')
  expect(m.deleteProblem).not.toHaveBeenCalled()
  await user.click(first!)
  expect(m.deleteProblem).toHaveBeenCalledWith('d')
  expect(screen.queryByText('A medias')).not.toBeInTheDocument()
})

test('sin cuenta, Guardar lleva a entrar y no hay carpetas', async () => {
  renderAt('/?ver=lista')
  await found(/Travesía/)
  expect(screen.getByRole('link', { name: 'Guardar' })).toHaveAttribute('href', `/login?volver=${encodeURIComponent('/bloques/a')}`)
  expect(screen.queryByRole('group', { name: 'Carpetas' })).not.toBeInTheDocument()
})

test('guardar en Favoritos la crea la primera vez, y desmarcar quita', async () => {
  const user = userEvent.setup()
  m.profile = me
  f.createFavorites.mockResolvedValue(folder('fav', 'Favoritos', [], true))
  renderAt()
  await found(/Travesía/)
  await user.click(button(/Guardar/))
  const box = await screen.findByRole('checkbox', { name: '♥ Favoritos' })
  await user.click(box)
  expect(f.createFavorites).toHaveBeenCalled()
  expect(f.addToFolder).toHaveBeenCalledWith('fav', 'a')
  expect(box).toBeChecked()
  await user.click(box)
  expect(f.removeFromFolder).toHaveBeenCalledWith('fav', 'a')
  expect(box).not.toBeChecked()
})

test('si guardar falla, la casilla vuelve atrás y lo dice', async () => {
  const user = userEvent.setup()
  m.profile = me
  f.listFolders.mockResolvedValue([folder('x', 'Calentar')])
  f.addToFolder.mockRejectedValueOnce(new Error('No se pudo guardar'))
  renderAt()
  await found(/Travesía/)
  await user.click(button(/Guardar/))
  const box = await screen.findByRole('checkbox', { name: 'Calentar' })
  await user.click(box)
  expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo guardar')
  expect(box).not.toBeChecked()
})

test('carpeta nueva desde Guardar mete el bloque; un nombre repetido no llega a la base', async () => {
  const user = userEvent.setup()
  m.profile = me
  f.listFolders.mockResolvedValue([folder('x', 'Calentar')])
  f.createFolder.mockResolvedValue(folder('y', 'Proyectos'))
  renderAt()
  await found(/Travesía/)
  await user.click(button(/Guardar/))
  const input = await screen.findByLabelText('Carpeta nueva')
  await user.type(input, 'calentar')
  await user.click(button('Crear'))
  expect(screen.getByRole('alert')).toHaveTextContent('Ya tienes una carpeta con ese nombre')
  expect(f.createFolder).not.toHaveBeenCalled()
  await user.clear(input)
  await user.type(input, 'Proyectos')
  await user.click(button('Crear'))
  expect(f.createFolder).toHaveBeenCalledWith('Proyectos')
  expect(f.addToFolder).toHaveBeenCalledWith('y', 'a')
})

test('elegir una carpeta deja solo sus bloques; una que no existe muestra todo', async () => {
  const user = userEvent.setup()
  m.profile = me
  f.listFolders.mockResolvedValue([folder('x', 'Calentar', ['b'])])
  const { unmount } = renderAt('/?ver=lista')
  await found(/Travesía/)
  await user.click(await screen.findByRole('button', { name: 'Calentar' }))
  expect(ruta()).toBe('/?carpeta=x&ver=lista')
  expect(listed()).toEqual(['Techo'])
  expect(title()).toHaveTextContent('Techo')
  await user.click(button('♥ Favoritos'))
  expect(screen.getAllByText('No hay bloques en esta carpeta').length).toBeGreaterThan(0)
  unmount()
  renderAt('/?ver=lista&carpeta=nada')
  await found(/Travesía/)
  expect(listed()).toEqual(['Travesía', 'Techo'])
})

test('la carpeta propia se renombra y se borra confirmando', async () => {
  const user = userEvent.setup()
  m.profile = me
  f.listFolders.mockResolvedValue([folder('x', 'Calentar', ['b'])])
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  renderAt('/?ver=lista&carpeta=x')
  await user.click(await screen.findByRole('button', { name: 'Renombrar' }))
  await user.clear(screen.getByLabelText('Nombre de la carpeta'))
  await user.type(screen.getByLabelText('Nombre de la carpeta'), 'Flojos')
  await user.click(button('Guardar nombre'))
  expect(f.renameFolder).toHaveBeenCalledWith('x', 'Flojos')
  await user.click(await screen.findByRole('button', { name: 'Borrar carpeta' }))
  expect(f.deleteFolder).toHaveBeenCalledWith('x')
  await vi.waitFor(() => expect(ruta()).toBe('/?ver=lista'))
})

test('sin pared activa lo dice; solo al admin le ofrece Administración', async () => {
  m.listPublishedWalls.mockResolvedValue([])
  const { unmount } = renderAt()
  expect(await screen.findByText('No hay ninguna pared activa')).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: /Administración/ })).not.toBeInTheDocument()
  unmount()
  m.profile = { id: 'u1', display_name: 'Yo', is_admin: true }
  renderAt()
  expect(await screen.findByRole('link', { name: 'Ir a Administración' })).toBeInTheDocument()
})

test('sin cuenta, ¡Hecho! lleva a entrar y vuelve al detalle', async () => {
  renderAt()
  await found(/Travesía/)
  expect(screen.getByRole('link', { name: '¡Hecho!' })).toHaveAttribute('href', `/login?volver=${encodeURIComponent('/bloques/a?hecho=1')}`)
})

test('con cuenta sin unirse, ¡Hecho! lleva a unirse y vuelve al detalle', async () => {
  m.unjoined = true
  renderAt()
  await found(/Travesía/)
  expect(screen.getByRole('link', { name: '¡Hecho!' })).toHaveAttribute('href', `/unirse?volver=${encodeURIComponent('/bloques/a?hecho=1')}`)
  m.unjoined = false
})

test('un miembro no ve Borrar bloque en el de otro', async () => {
  m.profile = { id: 'u1', display_name: 'Yo', is_admin: false }
  renderAt()
  await found(/Travesía/)
  expect(screen.queryByRole('button', { name: 'Borrar bloque' })).not.toBeInTheDocument()
})

test('el autor borra el suyo; sin repeticiones el aviso no las cuenta', async () => {
  const user = userEvent.setup()
  m.profile = { id: 'u9', display_name: 'Yo', is_admin: false }
  m.problemRepeats.mockResolvedValueOnce(0)
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
  renderAt()
  await found(/Travesía/)
  await user.click(screen.getByRole('button', { name: 'Borrar bloque' }))
  expect(confirm).toHaveBeenCalledWith('¿Borrar «Travesía»? No se puede deshacer.')
  expect(m.deleteProblem).toHaveBeenCalledWith('a')
})

test('el admin borra tras confirmar, con aviso de las repeticiones que se pierden', async () => {
  const user = userEvent.setup()
  m.profile = { id: 'u1', display_name: 'Yo', is_admin: true }
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true)
  renderAt()
  await found(/Travesía/)
  await user.click(screen.getByRole('button', { name: 'Borrar bloque' }))
  expect(confirm).toHaveBeenCalledWith('¿Borrar «Travesía»? Se perderán 12 repeticiones.')
  expect(m.deleteProblem).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Borrar bloque' }))
  expect(m.deleteProblem).toHaveBeenCalledWith('a')
  expect(await found(/Techo/)).toBeInTheDocument()
})

test('si el borrado falla, lo dice y el bloque sigue', async () => {
  const user = userEvent.setup()
  m.profile = { id: 'u1', display_name: 'Yo', is_admin: true }
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  m.deleteProblem.mockRejectedValueOnce(new Error('No se pudo borrar el bloque'))
  renderAt()
  await found(/Travesía/)
  await user.click(screen.getByRole('button', { name: 'Borrar bloque' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo borrar el bloque')
  expect(title()).toHaveTextContent('Travesía')
})

test('el aviso usa las repeticiones recién consultadas, no las de la carga', async () => {
  const user = userEvent.setup()
  m.profile = { id: 'u1', display_name: 'Yo', is_admin: true }
  m.problemRepeats.mockResolvedValue(15)
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
  renderAt()
  await found(/Travesía/)
  await user.click(screen.getByRole('button', { name: 'Borrar bloque' }))
  expect(m.problemRepeats).toHaveBeenCalledWith('a')
  expect(confirm).toHaveBeenCalledWith('¿Borrar «Travesía»? Se perderán 15 repeticiones.')
  expect(screen.getByRole('button', { name: 'Bloque siguiente' })).toBeEnabled()
})

test('si no se pueden consultar las repeticiones, no pide confirmar ni borra', async () => {
  const user = userEvent.setup()
  m.profile = { id: 'u1', display_name: 'Yo', is_admin: true }
  m.problemRepeats.mockRejectedValueOnce(new Error('x'))
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
  renderAt()
  await found(/Travesía/)
  await user.click(screen.getByRole('button', { name: 'Borrar bloque' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo borrar el bloque')
  expect(confirm).not.toHaveBeenCalled()
  expect(m.deleteProblem).not.toHaveBeenCalled()
})

test('mientras se borra no se puede cambiar de bloque', async () => {
  const user = userEvent.setup()
  m.profile = { id: 'u1', display_name: 'Yo', is_admin: true }
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  let finish!: () => void
  m.deleteProblem.mockReturnValueOnce(new Promise<void>((r) => { finish = r }))
  renderAt()
  await found(/Travesía/)
  await user.click(screen.getByRole('button', { name: 'Borrar bloque' }))
  expect(screen.getByRole('button', { name: 'Bloque siguiente' })).toBeDisabled()
  fireEvent.pointerDown(title(), { clientX: 200, clientY: 10 })
  fireEvent.pointerUp(title(), { clientX: 100, clientY: 10 })
  expect(title()).toHaveTextContent('Travesía')
  await act(async () => finish())
  expect(title()).toHaveTextContent('Techo')
})

test('si se sale de la pantalla durante el borrado, al terminar no vuelve a ella', async () => {
  const user = userEvent.setup()
  m.profile = { id: 'u1', display_name: 'Yo', is_admin: true }
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  let finish!: () => void
  m.deleteProblem.mockReturnValueOnce(new Promise<void>((r) => { finish = r }))
  render(
    <MemoryRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/bloques/nuevo" element={<p>crear</p>} />
      </Routes>
      <Where />
    </MemoryRouter>,
  )
  await found(/Travesía/)
  await user.click(screen.getByRole('button', { name: 'Borrar bloque' }))
  await user.click(screen.getByRole('link', { name: 'Crear' }))
  await act(async () => finish())
  expect(ruta()).toBe('/bloques/nuevo')
  expect(screen.getByText('crear')).toBeInTheDocument()
})
