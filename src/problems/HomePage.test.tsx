import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import type { ProblemListItem } from '../data/problems.ts'
import type { Panel, WallData } from '../data/walls.ts'

const m = vi.hoisted(() => ({
  loadVersion: vi.fn(),
  listProblems: vi.fn(),
  myAscentIds: vi.fn(async (_u: string) => new Set<string>()),
  deleteProblem: vi.fn(async (_id: string) => {}),
  problemRepeats: vi.fn(async (_id: string) => 12),
  signOut: vi.fn(),
  profile: null as null | { id: string; display_name: string; is_admin: boolean },
  /** Con cuenta pero sin haberse unido al grupo */
  unjoined: false,
}))
vi.mock('../data/wallsApi.ts', () => ({ loadVersion: m.loadVersion, panelImageUrl: () => 'blob:x' }))
vi.mock('../data/problems.ts', () => ({
  listProblems: m.listProblems, myAscentIds: m.myAscentIds, deleteProblem: m.deleteProblem,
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

beforeEach(() => {
  vi.clearAllMocks()
  m.profile = null
  m.loadVersion.mockResolvedValue(wall)
  m.listProblems.mockResolvedValue(rows)
  m.myAscentIds.mockResolvedValue(new Set())
  m.problemRepeats.mockResolvedValue(12)
})
afterEach(() => vi.restoreAllMocks())

test('están las pestañas y el enlace a Paredes Anteriores', async () => {
  renderAt('/?orden=grade')
  await found(/Techo/)
  expect(screen.getByRole('link', { name: 'Crear' })).toHaveAttribute('href', '/bloques/nuevo')
  expect(screen.getByRole('link', { name: 'Bloques' })).toHaveAttribute('href', '/bloques?orden=grade')
  expect(screen.getByRole('link', { name: 'Paredes Anteriores' })).toHaveAttribute('href', '/paredes')
})

test('la cabecera resume el bloque y el muro está en modo foco', async () => {
  const { container } = renderAt()
  await found(/Travesía/)
  expect(title()).toHaveTextContent('Travesía · 7A · ★4.2 · 12 rep.')
  expect(container.querySelector('image[data-layer="color"]')).toBeInTheDocument()
})

test('sin pared activa lo dice; solo al admin le ofrece Administración', async () => {
  m.loadVersion.mockResolvedValue(null)
  m.profile = { id: 'u1', display_name: 'Yo', is_admin: false }
  const { unmount } = renderAt()
  expect(await screen.findByText('No hay ninguna pared activa')).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: /Administración/ })).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Paredes Anteriores' })).toBeInTheDocument()
  unmount()
  m.profile = { ...m.profile, is_admin: true }
  renderAt()
  expect(await screen.findByRole('link', { name: 'Ir a Administración' })).toHaveAttribute('href', '/admin')
})

test('siguiente y anterior recorren la lista filtrada, sin borradores', async () => {
  const user = userEvent.setup()
  renderAt()
  await found(/Travesía/)
  expect(screen.getByRole('button', { name: 'Bloque anterior' })).toBeDisabled()
  await user.click(screen.getByRole('button', { name: 'Bloque siguiente' }))
  expect(title()).toHaveTextContent('Techo')
  expect(ruta()).toBe('/?bloque=b')
  expect(screen.getByRole('button', { name: 'Bloque siguiente' })).toBeDisabled()
  await user.click(screen.getByRole('button', { name: 'Bloque anterior' }))
  expect(title()).toHaveTextContent('Travesía')
})

test('deslizar 50 px o más sobre la cabecera cambia de bloque; menos, no', async () => {
  renderAt()
  await found(/Travesía/)
  const swipe = (from: number, to: number) => {
    fireEvent.pointerDown(title(), { clientX: from, clientY: 10 })
    fireEvent.pointerUp(title(), { clientX: to, clientY: 12 })
  }
  swipe(200, 160)
  expect(title()).toHaveTextContent('Travesía')
  swipe(200, 150)
  expect(title()).toHaveTextContent('Techo')
  swipe(100, 180)
  expect(title()).toHaveTextContent('Travesía')
})

test('?bloque= de uno que ya no existe muestra el primero', async () => {
  renderAt('/?bloque=borrado')
  expect(await found(/Travesía/)).toBeInTheDocument()
})

test('con filtros sin resultados lo dice y sigue el muro', async () => {
  renderAt('/?gmin=20')
  expect(await screen.findByText('Ningún bloque con esos filtros')).toBeInTheDocument()
  expect(screen.getByRole('img', { name: 'Muro Noviembre' })).toBeInTheDocument()
})

test('sin bloques publicados lo dice', async () => {
  m.listProblems.mockResolvedValue([])
  renderAt()
  expect(await screen.findByText('Aún no hay bloques en esta pared')).toBeInTheDocument()
})

test('el filtro de hechos se aplica con cuenta y se ignora sin ella', async () => {
  m.myAscentIds.mockResolvedValue(new Set(['a']))
  const { unmount } = renderAt('/?hechos=notMine')
  expect(await found(/Travesía/)).toBeInTheDocument()
  unmount()
  m.profile = { id: 'u1', display_name: 'Yo', is_admin: false }
  renderAt('/?hechos=notMine')
  expect(await found(/Techo/)).toBeInTheDocument()
})

test('la cabecera lleva al detalle y a ¡Hecho! del bloque actual, conservando los filtros', async () => {
  m.profile = { id: 'u1', display_name: 'Yo', is_admin: false }
  renderAt('/?orden=grade')
  await found(/Techo/)
  expect(screen.getByRole('link', { name: 'Ver detalle' })).toHaveAttribute('href', '/bloques/b?orden=grade')
  expect(screen.getByRole('link', { name: '¡Hecho!' })).toHaveAttribute('href', '/bloques/b?orden=grade')
})

test('sin cuenta, ¡Hecho! lleva a entrar y vuelve al detalle', async () => {
  renderAt()
  await found(/Travesía/)
  expect(screen.getByRole('link', { name: '¡Hecho!' }))
    .toHaveAttribute('href', `/login?volver=${encodeURIComponent('/bloques/a?hecho=1')}`)
})

test('con cuenta sin unirse, ¡Hecho! lleva a unirse y vuelve al detalle', async () => {
  m.unjoined = true
  renderAt()
  await found(/Travesía/)
  expect(screen.getByRole('link', { name: '¡Hecho!' }))
    .toHaveAttribute('href', `/unirse?volver=${encodeURIComponent('/bloques/a?hecho=1')}`)
  m.unjoined = false
})

test('en una pared que no está activa no hay ¡Hecho!, pero sí Ver detalle', async () => {
  m.loadVersion.mockResolvedValue({ ...wall, version: { ...wall.version, is_active: false } })
  renderAt()
  await found(/Travesía/)
  expect(screen.queryByRole('link', { name: '¡Hecho!' })).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Ver detalle' })).toBeInTheDocument()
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
        <Route path="/bloques" element={<p>la lista</p>} />
      </Routes>
      <Where />
    </MemoryRouter>,
  )
  await found(/Travesía/)
  await user.click(screen.getByRole('button', { name: 'Borrar bloque' }))
  await user.click(screen.getByRole('link', { name: 'Bloques' }))
  await act(async () => finish())
  expect(ruta()).toBe('/bloques')
  expect(screen.getByText('la lista')).toBeInTheDocument()
})
