import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import type { ProblemListItem } from '../data/problems.ts'
import type { Panel, WallData } from '../data/walls.ts'

const m = vi.hoisted(() => ({
  listArchivedWalls: vi.fn(),
  loadVersion: vi.fn(),
  listProblems: vi.fn(),
  deleteProblem: vi.fn(async (_id: string) => {}),
  profile: null as null | { id: string; display_name: string; is_admin: boolean },
}))
vi.mock('../data/wallsApi.ts', () => ({
  listArchivedWalls: m.listArchivedWalls, loadVersion: m.loadVersion,
  panelImageUrl: (p: Panel) => `blob:${p.id}`,
}))
vi.mock('../data/problems.ts', () => ({
  listProblems: m.listProblems, myAscentIds: async () => new Set<string>(), deleteProblem: m.deleteProblem,
  problemRepeats: async () => 2,
}))
vi.mock('../auth/AuthProvider.tsx', () => ({
  useAuth: () => ({ profile: m.profile, session: m.profile && {}, loading: false }),
}))

const { ArchivePage } = await import('./ArchivePage.tsx')
const { ArchivedWallPage } = await import('./ArchivedWallPage.tsx')

const panel: Panel = {
  id: 'p1', version_id: 'v0', position: 1, name: 'Frontal', angle_deg: 0, image_path: 'x',
  width_px: 1000, height_px: 1000, grid_cols: 10, grid_rows: 10, px_per_step: 100,
  outline: [], offset_x: 0, offset_y: 0,
}
const wall: WallData = {
  version: { id: 'v0', name: 'Verano', created_at: '', published_at: '2026-06-01T00:00:00Z', is_active: false },
  panels: [panel],
  holds: [{ id: 'h1', panelId: 'p1', kind: 'hold', shape: { type: 'ellipse', cx: 100, cy: 100, rx: 20, ry: 20, rot: 0 } }],
}
const problem = (over: Partial<ProblemListItem>): ProblemListItem => ({
  id: 'a', name: 'Travesía', version_id: 'v0', setter_id: 'u9', setter_grade: 10, consensus_grade: null,
  avg_stars: null, repeats: 2, description: '', feet_rule: 'marked', no_sharing: false, is_draft: false,
  created_at: '2026-03-01T00:00:00Z', updated_at: '2026-03-01T00:00:00Z', roles: { h1: 'start' }, setterName: 'Ana',
  ...over,
})
const archived = (id: string, name: string, problemCount: number) => ({
  id, name, publishedAt: '2026-06-01T12:00:00Z', coverPanel: id === 'v0' ? panel : null, problemCount, lastProblemAt: null,
})

function Where() {
  const loc = useLocation()
  return <output data-testid="ruta">{loc.pathname + loc.search}</output>
}
function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={<p>principal</p>} />
        <Route path="/paredes" element={<ArchivePage />} />
        <Route path="/paredes/:id" element={<ArchivedWallPage />} />
      </Routes>
      <Where />
    </MemoryRouter>,
  )
}
const ruta = () => screen.getByTestId('ruta').textContent
const found = (name: RegExp) => screen.findByRole('heading', { level: 2, name })
const admin = { id: 'u1', display_name: 'Yo', is_admin: true }

beforeEach(() => {
  vi.clearAllMocks()
  m.profile = null
  m.listArchivedWalls.mockResolvedValue([archived('v0', 'Verano', 2), archived('v9', 'Primavera', 1)])
  m.loadVersion.mockResolvedValue(wall)
  m.listProblems.mockResolvedValue([problem({}), problem({ id: 'd', name: 'A medias', is_draft: true, setter_id: 'u1' })])
})
afterEach(() => vi.restoreAllMocks())

test('lista las paredes anteriores en el orden recibido, con portada y número de bloques', async () => {
  renderAt('/paredes')
  const list = await screen.findByRole('list', { name: 'Paredes anteriores' })
  const links = within(list).getAllByRole('link')
  expect(links.map((a) => a.getAttribute('href'))).toEqual(['/paredes/v0', '/paredes/v9'])
  expect(links[0]).toHaveTextContent('Verano')
  expect(links[0]).toHaveTextContent('2 bloques')
  expect(links[1]).toHaveTextContent('1 bloque')
  expect(links[0]!.querySelector('img')).toHaveAttribute('src', 'blob:p1')
  expect(screen.getByRole('link', { name: 'Volver al muro' })).toHaveAttribute('href', '/')
})

test('sin ninguna lo dice', async () => {
  m.listArchivedWalls.mockResolvedValue([])
  renderAt('/paredes')
  expect(await screen.findByText('Aún no hay paredes anteriores')).toBeInTheDocument()
})

test('si la carga falla lo dice', async () => {
  m.listArchivedWalls.mockRejectedValue(new Error('x'))
  renderAt('/paredes')
  expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron cargar las paredes')
})

test('abrir una muestra su muro y sus bloques, sin Nuevo Bloque', async () => {
  const user = userEvent.setup()
  m.profile = admin
  renderAt('/paredes')
  await user.click(await screen.findByRole('link', { name: /Verano/ }))
  expect(await found(/Travesía/)).toBeInTheDocument()
  expect(m.loadVersion).toHaveBeenCalledWith('v0')
  expect(screen.getByRole('img', { name: 'Muro Verano' })).toBeInTheDocument()
  expect(screen.getByRole('heading', { level: 1, name: 'Verano' })).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: /Nuevo Bloque/ })).not.toBeInTheDocument()
  expect(screen.queryByText('A medias')).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Ver Bloques' })).toHaveAttribute('href', '/bloques?pared=v0')
  expect(screen.getByRole('link', { name: 'Paredes Anteriores' })).toHaveAttribute('href', '/paredes')
})

test('el admin ve Borrar bloque y borra', async () => {
  const user = userEvent.setup()
  m.profile = admin
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  renderAt('/paredes/v0')
  await found(/Travesía/)
  await user.click(screen.getByRole('button', { name: 'Borrar bloque' }))
  expect(m.deleteProblem).toHaveBeenCalledWith('a')
  expect(await screen.findByText('Aún no hay bloques en esta pared')).toBeInTheDocument()
})

test('un miembro no ve Borrar bloque', async () => {
  m.profile = { ...admin, is_admin: false }
  renderAt('/paredes/v0')
  await found(/Travesía/)
  expect(screen.queryByRole('button', { name: /Borrar/ })).not.toBeInTheDocument()
})

test('si la pared está activa, lleva a la principal con los mismos parámetros', async () => {
  m.loadVersion.mockResolvedValue({ ...wall, version: { ...wall.version, is_active: true } })
  renderAt('/paredes/v0?bloque=a')
  expect(await screen.findByText('principal')).toBeInTheDocument()
  expect(ruta()).toBe('/?bloque=a')
})

test('una pared que no existe o sin publicar lo dice', async () => {
  m.loadVersion.mockResolvedValue(null)
  const { unmount } = renderAt('/paredes/nada')
  expect(await screen.findByText('Esa pared no existe')).toBeInTheDocument()
  unmount()
  m.loadVersion.mockResolvedValue({ ...wall, version: { ...wall.version, published_at: null } })
  renderAt('/paredes/v0')
  expect(await screen.findByText('Esa pared no existe')).toBeInTheDocument()
})
