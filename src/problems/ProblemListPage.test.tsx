import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import type { ProblemListItem } from '../data/problems.ts'

const m = vi.hoisted(() => ({
  loadVersion: vi.fn(),
  listProblems: vi.fn(),
  myAscentIds: vi.fn(async (_u: string) => new Set<string>()),
  deleteDraft: vi.fn(async (_id: string) => {}),
  profile: null as null | { id: string; display_name: string; is_admin: boolean },
}))
vi.mock('../data/wallsApi.ts', () => ({ loadVersion: m.loadVersion }))
vi.mock('../data/problems.ts', () => ({
  listProblems: m.listProblems, myAscentIds: m.myAscentIds, deleteDraft: m.deleteDraft,
}))
vi.mock('../auth/AuthProvider.tsx', () => ({
  useAuth: () => ({ profile: m.profile, session: m.profile && {}, loading: false }),
}))

const { ProblemListPage } = await import('./ProblemListPage.tsx')

const wall = {
  version: { id: 'v1', name: 'Noviembre', created_at: '', published_at: '2026-11-01', is_active: true },
  panels: [], holds: [],
}
const problem = (over: Partial<ProblemListItem>): ProblemListItem => ({
  id: 'x', name: 'X', version_id: 'v1', setter_id: 'u9', setter_grade: 10, consensus_grade: null,
  avg_stars: null, repeats: 0, description: '', feet_rule: 'marked', no_sharing: false, is_draft: false,
  created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z', roles: {}, setterName: 'Ana',
  ...over,
})
const rows = [
  problem({ id: 'a', name: 'Travesía', avg_stars: 4.2, repeats: 12, created_at: '2026-03-01T00:00:00Z' }),
  problem({ id: 'b', name: 'Techo', setter_grade: 4, setter_id: 'u8', setterName: 'Blas', created_at: '2026-02-01T00:00:00Z' }),
  problem({ id: 'd', name: 'A medias', is_draft: true, setter_id: 'u1', setterName: 'Yo' }),
]
const me = { id: 'u1', display_name: 'Yo', is_admin: false }

function Where() {
  const loc = useLocation()
  return <output data-testid="ruta">{loc.pathname + loc.search}</output>
}
function renderAt(path = '/bloques') {
  return render(<MemoryRouter initialEntries={[path]}><ProblemListPage /><Where /></MemoryRouter>)
}
const ruta = () => screen.getByTestId('ruta').textContent
const list = () => screen.getByRole('list', { name: 'Bloques' })
const names = () => within(list()).getAllByRole('link').map((a) => a.querySelector('strong')?.textContent)
const ready = () => screen.findByRole('list', { name: 'Bloques' })
const openFilters = () => fireEvent.click(screen.getByRole('button', { name: /^Filtros/ }))

beforeEach(() => {
  vi.clearAllMocks()
  m.profile = null
  m.loadVersion.mockResolvedValue(wall)
  m.listProblems.mockResolvedValue(rows)
  m.myAscentIds.mockResolvedValue(new Set())
})
afterEach(() => vi.restoreAllMocks())

test('lista los bloques publicados con sus datos', async () => {
  renderAt()
  await ready()
  expect(names()).toEqual(['Travesía', 'Techo'])
  expect(within(list()).getByRole('link', { name: /Travesía/ })).toHaveTextContent('7A · ★4.2 · 12 rep. · Ana')
})

test('los filtros y el orden se leen y se guardan en la URL', async () => {
  const user = userEvent.setup()
  renderAt('/bloques?orden=grade')
  await ready()
  expect(names()).toEqual(['Techo', 'Travesía'])
  openFilters()
  expect(screen.getByLabelText('Orden')).toHaveValue('grade')
  await user.selectOptions(screen.getByLabelText('Grado mínimo'), '6C')
  expect(names()).toEqual(['Travesía'])
  expect(ruta()).toBe('/bloques?gmin=8&orden=grade')
  await user.selectOptions(screen.getByLabelText('Grado mínimo'), 'Cualquiera')
  await user.selectOptions(screen.getByLabelText('Grado máximo'), '6A')
  expect(names()).toEqual(['Techo'])
  await user.selectOptions(screen.getByLabelText('Grado máximo'), 'Cualquiera')
  await user.selectOptions(screen.getByLabelText('Estrellas'), '4')
  expect(names()).toEqual(['Travesía'])
  await user.selectOptions(screen.getByLabelText('Estrellas'), 'Cualquiera')
  await user.selectOptions(screen.getByLabelText('Autor'), 'Blas')
  expect(names()).toEqual(['Techo'])
  expect(ruta()).toBe('/bloques?autor=u8&orden=grade')
})

test('tocar un bloque abre la principal con ese bloque y los mismos filtros', async () => {
  const user = userEvent.setup()
  renderAt('/bloques?orden=popular&bloque=a')
  await ready()
  await user.click(within(list()).getByRole('link', { name: /Techo/ }))
  expect(ruta()).toBe('/?orden=popular&bloque=b')
})

test('volver al muro conserva filtros y bloque', async () => {
  renderAt('/bloques?orden=popular&bloque=b')
  await ready()
  expect(screen.getByRole('link', { name: 'Muro' })).toHaveAttribute('href', '/?orden=popular&bloque=b')
})

test('sin cuenta no hay filtro de hechos ni borradores', async () => {
  renderAt()
  await ready()
  openFilters()
  expect(screen.queryByLabelText('Hechos')).not.toBeInTheDocument()
  expect(screen.queryByText('Borrador')).not.toBeInTheDocument()
  expect(screen.queryByText('A medias')).not.toBeInTheDocument()
})

test('con cuenta se puede filtrar por hechos o no', async () => {
  const user = userEvent.setup()
  m.profile = me
  m.myAscentIds.mockResolvedValue(new Set(['a']))
  renderAt()
  await ready()
  openFilters()
  await user.selectOptions(screen.getByLabelText('Hechos'), 'Sin hacer')
  expect(names()).toEqual(['Techo'])
  expect(ruta()).toBe('/bloques?hechos=notMine')
})

test('con filtros sin resultados lo dice', async () => {
  renderAt('/bloques?gmin=20')
  expect(await screen.findByText('Ningún bloque con esos filtros')).toBeInTheDocument()
})

test('tu borrador sale arriba, marcado, con enlace a editar y borrado confirmado', async () => {
  const user = userEvent.setup()
  m.profile = me
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true)
  renderAt()
  await ready()
  const drafts = screen.getByRole('list', { name: 'Tus borradores' })
  expect(drafts.compareDocumentPosition(list()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(within(drafts).getByText('Borrador')).toBeInTheDocument()
  expect(within(drafts).getByRole('link', { name: /A medias/ })).toHaveAttribute('href', '/bloques/d/editar')
  await user.click(within(drafts).getByRole('button', { name: 'Borrar borrador' }))
  expect(confirm).toHaveBeenCalledWith('¿Borrar el borrador «A medias»? No se puede deshacer.')
  expect(m.deleteDraft).not.toHaveBeenCalled()
  await user.click(within(drafts).getByRole('button', { name: 'Borrar borrador' }))
  expect(m.deleteDraft).toHaveBeenCalledWith('d')
  expect(screen.queryByText('A medias')).not.toBeInTheDocument()
})

test('en una pared apagada los borradores no se editan ni se borran desde aquí', async () => {
  m.profile = me
  m.loadVersion.mockResolvedValue({ ...wall, version: { ...wall.version, is_active: false } })
  renderAt()
  await ready()
  expect(screen.getByText('A medias')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Borrar borrador' })).not.toBeInTheDocument()
  expect(screen.queryByRole('link', { name: /A medias/ })).not.toBeInTheDocument()
})

test('sin pared activa lo dice', async () => {
  m.loadVersion.mockResolvedValue(null)
  renderAt()
  expect(await screen.findByText('No hay ninguna pared activa')).toBeInTheDocument()
})

test('con ?pared= lista esa pared y los enlaces vuelven a ella', async () => {
  const user = userEvent.setup()
  m.profile = me
  m.loadVersion.mockResolvedValue({ ...wall, version: { ...wall.version, id: 'v0', is_active: false } })
  renderAt('/bloques?pared=v0&orden=popular')
  await ready()
  expect(m.loadVersion).toHaveBeenCalledWith('v0')
  expect(m.listProblems).toHaveBeenCalledWith('v0')
  expect(screen.getByRole('link', { name: 'Volver al muro' })).toHaveAttribute('href', '/paredes/v0?orden=popular')
  expect(screen.queryByRole('button', { name: 'Borrar borrador' })).not.toBeInTheDocument()
  expect(screen.queryByRole('link', { name: /A medias|Nuevo Bloque/ })).not.toBeInTheDocument()
  openFilters()
  await user.selectOptions(screen.getByLabelText('Estrellas'), '4')
  await user.click(within(list()).getByRole('link', { name: /Travesía/ }))
  expect(ruta()).toBe('/paredes/v0?stars=4&orden=popular&bloque=a')
})

test('con ?pared= de una pared que no existe lo dice', async () => {
  m.loadVersion.mockResolvedValue(null)
  renderAt('/bloques?pared=nada')
  expect(await screen.findByText('Esa pared no existe')).toBeInTheDocument()
})

test('un autor o unos valores desconocidos en la URL se ignoran y los selectores coinciden', async () => {
  renderAt('/bloques?autor=nobody&gmin=99&stars=9')
  await ready()
  expect(names()).toEqual(['Travesía', 'Techo'])
  openFilters()
  expect(screen.getByLabelText('Autor')).toHaveValue('')
  expect(screen.getByLabelText('Grado mínimo')).toHaveValue('')
  expect(screen.getByLabelText('Estrellas')).toHaveValue('')
})

test('los botones de regla empiezan apagados, alternan y se quitan con «Quitar filtros»', async () => {
  const user = userEvent.setup()
  renderAt()
  await ready()
  expect(screen.getByRole('button', { name: 'Pies libres' })).toHaveAttribute('aria-pressed', 'false')
  expect(screen.queryByRole('button', { name: 'Quitar filtros' })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Pies libres' }))
  expect(ruta()).toBe('/bloques?pies=libres')
  await user.click(screen.getByRole('button', { name: 'Pies libres' }))
  expect(ruta()).toBe('/bloques?pies=marcados')
  await user.click(screen.getByRole('button', { name: 'Pies marcados' }))
  expect(ruta()).toBe('/bloques?pies=libres')
  await user.click(screen.getByRole('button', { name: 'Se comparte' }))
  await user.click(screen.getByRole('button', { name: 'Se comparte' }))
  expect(ruta()).toBe('/bloques?pies=libres&compartir=no')
  await user.click(screen.getByRole('button', { name: 'Quitar filtros' }))
  expect(ruta()).toBe('/bloques')
})
