import { act, render, screen, within, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router'
import type { Ascent } from '../data/ascents.ts'
import type { ProblemListItem } from '../data/problems.ts'
import type { WallData } from '../data/walls.ts'

const m = vi.hoisted(() => ({
  loadProblem: vi.fn(),
  listProblems: vi.fn(),
  myAscentIds: vi.fn(),
  loadVersion: vi.fn(),
  listPublishedWalls: vi.fn(async () => [{ id: 'v1', name: 'Noviembre', is_active: true }]),
  listAscents: vi.fn(),
  logAscent: vi.fn(),
  deleteProblem: vi.fn(),
  problemRepeats: vi.fn(),
  deleteAscent: vi.fn(),
  auth: { profile: null as null | { id: string; display_name: string; is_admin: boolean }, session: null as null | object, loading: false },
}))
const f = vi.hoisted(() => ({
  listFolders: vi.fn(), createFolder: vi.fn(), createFavorites: vi.fn(), renameFolder: vi.fn(),
  deleteFolder: vi.fn(), addToFolder: vi.fn(), removeFromFolder: vi.fn(),
}))
vi.mock('../data/folders.ts', async (original) => ({ ...(await original<object>()), ...f }))
vi.mock('../data/wallsApi.ts', () => ({ loadVersion: m.loadVersion, listPublishedWalls: m.listPublishedWalls, panelImageUrl: () => 'blob:x' }))
vi.mock('../data/problems.ts', () => ({
  loadProblem: m.loadProblem, listProblems: m.listProblems, myAscentIds: m.myAscentIds,
  deleteProblem: m.deleteProblem, problemRepeats: m.problemRepeats,
}))
const v = vi.hoisted(() => ({ listVariants: vi.fn(async () => [] as { id: string; name: string; setter_grade: number; setter_id: string }[]), problemName: vi.fn(async () => 'Padre') }))
vi.mock('../data/variants.ts', () => v)
vi.mock('../data/ascents.ts', () => ({
  listAscents: m.listAscents, logAscent: m.logAscent, deleteAscent: m.deleteAscent,
}))
const listMySites = vi.hoisted(() => vi.fn(async () => [] as { id: string; name: string; active: boolean }[]))
vi.mock('../data/siteAdmin.ts', () => ({ listMySites }))
vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => ({ ...m.auth, signOut: vi.fn() }) }))

const { ProblemDetailPage } = await import('./ProblemDetailPage.tsx')
const { HomePage } = await import('./HomePage.tsx')

const wall: WallData = {
  version: { id: 'v1', site_id: 's1', name: 'Noviembre', created_at: '', published_at: '2026-11-01', is_active: true, is_private: false, ends_on: null },
  panels: [{
    id: 'p1', version_id: 'v1', position: 1, name: 'Frontal', angle_deg: 0, image_path: 'x',
    width_px: 1000, height_px: 1000, grid_cols: 10, grid_rows: 10, px_per_step: 100,
    outline: [], offset_x: 0, offset_y: 0,
  }],
  holds: [{ id: 'h1', panelId: 'p1', kind: 'hold', shape: { type: 'ellipse', cx: 100, cy: 100, rx: 20, ry: 20, rot: 0 } }],
}
const oldWall = { ...wall, version: { ...wall.version, is_active: false } }
const problem: ProblemListItem = {
  id: 'a', name: 'Travesía', version_id: 'v1', setter_id: 'u9', setter_grade: 8, consensus_grade: 10,
  avg_stars: 4.2, repeats: 12, description: 'Sin la arista', feet_rule: 'free', no_sharing: false, parent_id: null, is_draft: false,
  created_at: '2026-03-01T00:00:00Z', updated_at: '2026-03-01T00:00:00Z', roles: { h1: 'start' }, setterName: 'Ana',
}
const ascents: Ascent[] = [
  { id: 'x1', userId: 'u1', name: 'Yo', hidden: false, createdAt: '', climbedOn: '2026-11-30', stars: 4, grade: 10, attempts: 1 },
  { id: 'x2', userId: 'u8', name: 'Blas', hidden: false, createdAt: '', climbedOn: '2026-11-02', stars: 3, grade: 11, attempts: null },
]
const me = { id: 'u1', display_name: 'Yo', is_admin: false }
function signIn(over: Partial<typeof me> = {}) {
  m.auth.profile = { ...me, ...over }
  m.auth.session = {}
}

function Where() {
  const loc = useLocation()
  return <output data-testid="ruta">{loc.pathname + loc.search}</output>
}
// El «atrás» del navegador
function Back() {
  const navigate = useNavigate()
  return <button type="button" onClick={() => navigate(-1)}>atrás</button>
}
type Entry = string | { pathname: string; state: unknown }
function renderAt(entry: Entry = '/bloques/a', before: Entry[] = []) {
  return render(
    <MemoryRouter initialEntries={[...before, entry]} initialIndex={before.length}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/bloques/:id" element={<ProblemDetailPage />} />
      </Routes>
      <Where />
      <Back />
    </MemoryRouter>,
  )
}
// Con el muro ya cargado: hasta entonces no se sabe qué acciones se permiten
const ready = () => screen.findByRole('img', { name: 'Muro Noviembre' })
const stat = (label: string) => screen.getByText(label, { selector: 'dt' }).nextElementSibling
const done = () => screen.queryByRole('button', { name: '¡Hecho!' })
const edit = () => screen.queryByRole('link', { name: 'Editar bloque' })
const openMenu = () => fireEvent.click(screen.getByRole('button', { name: 'Más opciones del bloque' }))

beforeEach(() => {
  f.listFolders.mockResolvedValue([])
  vi.clearAllMocks()
  listMySites.mockResolvedValue([])
  m.auth.profile = null
  m.auth.session = null
  m.loadProblem.mockResolvedValue(problem)
  m.loadVersion.mockResolvedValue(wall)
  m.listAscents.mockResolvedValue(ascents)
  m.listProblems.mockResolvedValue([problem])
  m.myAscentIds.mockResolvedValue(new Set())
  m.logAscent.mockResolvedValue(undefined)
  m.deleteAscent.mockResolvedValue(undefined)
  m.deleteProblem.mockResolvedValue(undefined)
  m.problemRepeats.mockResolvedValue(12)
})
afterEach(() => vi.restoreAllMocks())

test('muestra grado, nombre, estrellas, reglas y datos, con el muro marcado', async () => {
  const { container } = renderAt()
  await ready()
  expect(screen.getByText('Ana', { selector: 'b' })).toBeInTheDocument()
  expect(stat('dice Ana')).toHaveTextContent('6C')
  expect(stat('dice la gente')).toHaveTextContent('7A')
  expect(stat('nota')).toHaveTextContent('4,2')
  expect(stat('repeticiones')).toHaveTextContent('12')
  expect(screen.getByRole('list', { name: 'Reglas' })).toHaveTextContent('Pies libres')
  expect(screen.getByRole('region', { name: 'Comentario del autor' })).toHaveTextContent('Sin la arista')
  expect(container.querySelector('image[data-layer="color"]')).toBeInTheDocument()
  expect(m.loadProblem).toHaveBeenCalledWith('a')
  expect(m.loadVersion).toHaveBeenCalledWith('v1')
})

test('sin valoraciones ni consenso lo dice con un guion', async () => {
  m.loadProblem.mockResolvedValue({ ...problem, consensus_grade: null, avg_stars: null, repeats: 0, feet_rule: 'marked' })
  renderAt()
  await ready()
  expect(stat('dice la gente')).toHaveTextContent('–')
  expect(stat('nota')).toHaveTextContent('–')
  expect(stat('repeticiones')).toHaveTextContent('0')
  expect(screen.getByRole('list', { name: 'Reglas' })).toHaveTextContent('Solo pies marcados')
})

test('un visitante no ve quién lo ha hecho; ¡Hecho! le lleva a entrar y volver', async () => {
  renderAt()
  await ready()
  expect(screen.queryByText('Quién lo ha hecho')).not.toBeInTheDocument()
  expect(m.listAscents).not.toHaveBeenCalled()
  expect(screen.getByRole('link', { name: '¡Hecho!' }))
    .toHaveAttribute('href', `/login?volver=${encodeURIComponent('/bloques/a?hecho=1')}`)
  expect(edit()).not.toBeInTheDocument()
})

test('con cuenta sin unirse, ¡Hecho! lleva a unirse', async () => {
  m.auth.session = {}
  renderAt()
  await ready()
  expect(screen.getByRole('link', { name: '¡Hecho!' }))
    .toHaveAttribute('href', `/unirse?volver=${encodeURIComponent('/bloques/a?hecho=1')}`)
})

test('un miembro ve quién lo ha hecho, con fecha e intentos', async () => {
  signIn()
  renderAt()
  const list = await screen.findByRole('list', { name: 'Quién lo ha hecho' })
  const [mine, other] = within(list).getAllByRole('listitem')
  expect(mine).toHaveTextContent('Yo')
  expect(mine).toHaveTextContent(/30 nov.*Flash/)
  expect(other).toHaveTextContent('Blas')
  expect(other).toHaveTextContent(/2 nov$/)
  expect(within(mine!).getByRole('button', { name: 'Borrar' })).toBeInTheDocument()
  expect(within(other!).queryByRole('button', { name: /Borrar/ })).not.toBeInTheDocument()
})

test('¡Hecho!: el grado empieza en el consenso; 4 estrellas y 7A llegan a logAscent y se refresca', async () => {
  const user = userEvent.setup()
  signIn()
  m.loadProblem.mockResolvedValueOnce({ ...problem, consensus_grade: 11 })
  renderAt()
  await ready()
  await user.click(done()!)
  expect(within(screen.getByRole('group', { name: 'Grado' })).getByText(/^[5-9]/).textContent).toBe('7A+')
  await user.click(screen.getByRole('button', { name: '4 estrellas' }))
  await user.click(screen.getByRole('button', { name: 'Bajar grado' }))
  await user.click(screen.getByRole('button', { name: 'Más intentos' }))
  m.loadProblem.mockResolvedValue({ ...problem, repeats: 13 })
  await user.click(screen.getByRole('button', { name: 'Apuntar' }))
  expect(m.logAscent).toHaveBeenCalledWith({ problemId: 'a', name: 'Travesía', stars: 4, grade: 10, attempts: 1 })
  expect(await screen.findByRole('dialog', { name: 'Apuntado' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Volver al bloque' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  await vi.waitFor(() => expect(stat('repeticiones')).toHaveTextContent('13'))
  // Al abrir, al refrescar y para saber de quién es la corona
  expect(m.listAscents).toHaveBeenCalledTimes(3)
})

test('sin consenso, el grado empieza en el del autor; sin estrellas no se apunta', async () => {
  const user = userEvent.setup()
  signIn()
  m.loadProblem.mockResolvedValue({ ...problem, consensus_grade: null })
  renderAt()
  await ready()
  await user.click(done()!)
  expect(within(screen.getByRole('group', { name: 'Grado' })).getByText(/^[5-9]/).textContent).toBe('6C')
  expect(screen.getByRole('button', { name: 'Pon intentos y nota' })).toBeDisabled()
  expect(m.logAscent).not.toHaveBeenCalled()
})

test('los intentos son obligatorios: Flash, del 2 al 9 y 10+', async () => {
  const user = userEvent.setup()
  signIn()
  renderAt()
  await ready()
  await user.click(done()!)
  const group = within(screen.getByRole('group', { name: 'Intentos' }))
  await user.click(screen.getByRole('button', { name: '4 estrellas' }))
  expect(screen.getByRole('button', { name: 'Pon intentos' })).toBeDisabled()
  const seen: string[] = []
  for (let i = 0; i < 10; i++) {
    await user.click(group.getByRole('button', { name: 'Más intentos' }))
    seen.push(group.getByRole('button', { name: 'Más intentos' }).previousElementSibling!.textContent!)
  }
  expect(seen).toEqual(['Flash', '2', '3', '4', '5', '6', '7', '8', '9', '10+'])
  expect(group.getByRole('button', { name: 'Más intentos' })).toBeDisabled()
  await user.click(screen.getByRole('button', { name: 'Apuntar' }))
  expect(m.logAscent).toHaveBeenCalledWith(expect.objectContaining({ attempts: 10 }))
})

test('si no se puede apuntar, lo dice y el formulario sigue', async () => {
  const user = userEvent.setup()
  signIn()
  m.logAscent.mockRejectedValue(new Error('No se pudo apuntar la ascensión'))
  renderAt()
  await ready()
  await user.click(done()!)
  await user.click(screen.getByRole('button', { name: '5 estrellas' }))
  await user.click(screen.getByRole('button', { name: 'Más intentos' }))
  await user.click(screen.getByRole('button', { name: 'Apuntar' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo apuntar la ascensión')
  expect(screen.getByRole('dialog')).toBeInTheDocument()
})

test('al llegar desde ¡Hecho! de la principal, el formulario ya está abierto y se puede cerrar', async () => {
  const user = userEvent.setup()
  signIn()
  renderAt({ pathname: '/bloques/a', state: { hecho: true } })
  expect(await screen.findByRole('dialog', { name: '¡Hecho!' })).toBeInTheDocument()
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('borrar mi ascensión la quita y deja deshacer', async () => {
  const user = userEvent.setup()
  signIn()
  renderAt()
  await user.click(await screen.findByRole('button', { name: 'Borrar' }))
  expect(screen.queryByRole('button', { name: 'Borrar' })).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Deshacer' }))
  expect(screen.getByRole('button', { name: 'Borrar' })).toBeInTheDocument()
  expect(m.deleteAscent).not.toHaveBeenCalled()
})

test('pasado el plazo se borra y se refresca', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  signIn()
  renderAt()
  await user.click(await screen.findByRole('button', { name: 'Borrar' }))
  m.listAscents.mockResolvedValue([ascents[1]])
  await act(async () => { await vi.advanceTimersByTimeAsync(6100) })
  expect(m.deleteAscent).toHaveBeenCalledWith('x1')
  await vi.waitFor(() => expect(m.loadProblem).toHaveBeenCalledTimes(2))
  vi.useRealTimers()
})

test('si el borrado de la ascensión falla, lo dice', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  signIn()
  m.deleteAscent.mockRejectedValue(new Error('No se pudo borrar la ascensión'))
  renderAt()
  await user.click(await screen.findByRole('button', { name: 'Borrar' }))
  await act(async () => { await vi.advanceTimersByTimeAsync(6100) })
  expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo borrar la ascensión')
  vi.useRealTimers()
})

test('en una pared apagada o archivada no hay ¡Hecho!, ni Borrar, ni Editar', async () => {
  signIn({ is_admin: true })
  m.loadVersion.mockResolvedValue(oldWall)
  renderAt({ pathname: '/bloques/a', state: { hecho: true } })
  await screen.findByRole('list', { name: 'Quién lo ha hecho' })
  await screen.findByRole('img', { name: 'Muro Noviembre' })
  expect(done()).not.toBeInTheDocument()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Borrar' })).not.toBeInTheDocument()
  expect(edit()).not.toBeInTheDocument()
  // No se vuelve al muro principal con un bloque de otra pared: a la lista, con esa pared marcada
  expect(screen.getByRole('link', { name: 'Volver a la lista' })).toHaveAttribute('href', '/?paredes=v1&ver=lista')
})

test.each([
  ['el autor', { id: 'u9' }, true],
  ['el admin', { is_admin: true }, true],
  ['otro miembro', {}, false],
])('Editar bloque en la pared activa: %s', async (_who, over, shown) => {
  signIn(over)
  renderAt()
  await screen.findByRole('img', { name: 'Muro Noviembre' })
  openMenu()
  if (shown) expect(edit()).toHaveAttribute('href', '/bloques/a/editar')
  else expect(edit()).not.toBeInTheDocument()
})

test('un borrador se marca como tal y no admite ascensiones', async () => {
  signIn({ id: 'u9' })
  m.loadProblem.mockResolvedValue({ ...problem, is_draft: true })
  renderAt()
  await screen.findByRole('img', { name: 'Muro Noviembre' })
  expect(screen.getByText('Borrador')).toBeInTheDocument()
  expect(done()).not.toBeInTheDocument()
  expect(screen.queryByText(/Quién lo ha hecho/)).not.toBeInTheDocument()
  openMenu()
  expect(edit()).toBeInTheDocument()
})

test('un bloque que no existe lo dice; un fallo de carga, también', async () => {
  m.loadProblem.mockResolvedValueOnce(null)
  const { unmount } = renderAt()
  expect(await screen.findByText('Este bloque no existe')).toBeInTheDocument()
  unmount()
  m.loadProblem.mockRejectedValueOnce(new Error('x'))
  renderAt()
  expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo cargar el bloque')
})

test('al volver al muro se conservan los filtros y «hechos» cuenta la ascensión nueva', async () => {
  const user = userEvent.setup()
  signIn()
  renderAt('/bloques/a?hechos=notMine')
  await ready()
  await user.click(done()!)
  await user.click(screen.getByRole('button', { name: '4 estrellas' }))
  await user.click(screen.getByRole('button', { name: 'Más intentos' }))
  await user.click(screen.getByRole('button', { name: 'Apuntar' }))
  await user.click(await screen.findByRole('button', { name: 'Volver al bloque' }))
  m.myAscentIds.mockResolvedValue(new Set(['a']))
  await user.click(screen.getByRole('link', { name: 'Volver al muro' }))
  expect(screen.getByTestId('ruta').textContent).toBe('/?hechos=notMine&bloque=a')
  expect(await screen.findByText('Ningún bloque')).toBeInTheDocument()
})

function deferred() {
  let resolve!: () => void
  let reject!: (e: Error) => void
  const promise = new Promise<void>((ok, ko) => { resolve = ok; reject = ko })
  return { promise, resolve, reject }
}

async function logWithStars(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: '4 estrellas' }))
  await user.click(screen.getByRole('button', { name: 'Más intentos' }))
  await user.click(screen.getByRole('button', { name: 'Apuntar' }))
}

test('si se sale mientras guarda, al terminar no vuelve al detalle', async () => {
  const user = userEvent.setup()
  signIn()
  const saving = deferred()
  m.logAscent.mockReturnValue(saving.promise)
  renderAt({ pathname: '/bloques/a', state: { hecho: true } }, ['/'])
  await ready()
  await logWithStars(user)
  await user.click(screen.getByRole('button', { name: 'atrás' }))
  expect(screen.getByTestId('ruta').textContent).toBe('/')
  await act(async () => saving.resolve())
  expect(screen.getByTestId('ruta').textContent).toBe('/')
})

test('mientras guarda, la hoja no se puede cerrar: ni Escape, ni tocando fuera', async () => {
  const user = userEvent.setup()
  signIn()
  const saving = deferred()
  m.logAscent.mockReturnValue(saving.promise)
  const { container } = renderAt()
  await ready()
  await user.click(done()!)
  await logWithStars(user)
  expect(screen.getByRole('button', { name: 'Apuntar' })).toBeDisabled()
  await user.keyboard('{Escape}')
  await user.click(container.querySelector('.sheet-backdrop')!)
  expect(screen.getByRole('dialog')).toBeInTheDocument()
  await act(async () => saving.resolve())
  await user.click(await screen.findByRole('button', { name: 'Volver al bloque' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(m.logAscent).toHaveBeenCalledTimes(1)
})

test('si falla al guardar, la hoja se puede volver a cerrar', async () => {
  const user = userEvent.setup()
  signIn()
  m.logAscent.mockRejectedValue(new Error('No se pudo apuntar la ascensión'))
  renderAt()
  await ready()
  await user.click(done()!)
  await logWithStars(user)
  await screen.findByRole('alert')
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test.each([
  ['el bloque', () => m.loadProblem.mockRejectedValue(new Error('x'))],
  ['quién lo ha hecho', () => m.listAscents.mockRejectedValue(new Error('x'))],
])('si tras apuntar no se puede recargar %s, la página sigue y dice que se apuntó', async (_what, break_) => {
  const user = userEvent.setup()
  signIn()
  renderAt()
  await screen.findByRole('list', { name: 'Quién lo ha hecho' })
  await ready()
  await user.click(done()!)
  break_()
  await logWithStars(user)
  expect(await screen.findByText(
    'Ascensión apuntada, pero no se ha podido actualizar la página. Recárgala para ver los datos.')).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Travesía' })).toBeInTheDocument()
  expect(screen.getByRole('list', { name: 'Quién lo ha hecho' })).toBeInTheDocument()
  expect(screen.queryByText('No se pudo cargar el bloque')).not.toBeInTheDocument()
})

test('si tras borrar no se puede recargar, la página sigue y dice que se borró', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  signIn()
  renderAt()
  const borrar = await screen.findByRole('button', { name: 'Borrar' })
  m.loadProblem.mockRejectedValue(new Error('x'))
  await user.click(borrar)
  await act(async () => { await vi.advanceTimersByTimeAsync(6100) })
  expect(await screen.findByText(/Ascensión borrada, pero no se ha podido actualizar/)).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Travesía' })).toBeInTheDocument()
  vi.useRealTimers()
})

test('al volver de entrar con ?hecho=1 el formulario está abierto; al cerrarlo se limpia la ruta', async () => {
  const user = userEvent.setup()
  signIn()
  renderAt('/bloques/a?hechos=notMine&hecho=1')
  expect(await screen.findByRole('dialog', { name: '¡Hecho!' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Volver al muro' })).toHaveAttribute('href', '/?hechos=notMine&bloque=a')
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(screen.getByTestId('ruta').textContent).toBe('/bloques/a?hechos=notMine')
})

test('enseña el rey del bloque entre quienes no se ocultan', async () => {
  signIn()
  const today = new Date().toLocaleDateString('sv-SE')
  const a = (id: string, userId: string, name: string, hidden = false) =>
    ({ id, userId, name, hidden, createdAt: id, climbedOn: today, stars: 3, grade: 10 })
  m.listAscents.mockResolvedValue([a('1', 'a', 'Ana'), a('2', 'a', 'Ana'), a('3', 'b', 'Bea', true), a('4', 'b', 'Bea', true), a('5', 'b', 'Bea', true)])
  renderAt()
  const crown = await screen.findByRole('button', { name: 'Rey del bloque: Ana. Qué significa' })
  await userEvent.click(crown)
  expect(screen.getByText(/90 días \(2\)/)).toBeInTheDocument()
})

test('una fila por persona: cuántas veces y su mejor intento; de entrada, tres', async () => {
  signIn()
  const a = (id: string, userId: string, attempts: number | null, climbedOn = '2026-11-02') =>
    ({ id, userId, name: userId, hidden: false, createdAt: id, climbedOn, stars: 3, grade: 10, attempts })
  m.listAscents.mockResolvedValue([a('5', 'Ana', 4, '2026-11-30'), a('4', 'Bea', 2), a('3', 'Ana', 1), a('2', 'Cris', 10), a('1', 'Dani', null)])
  renderAt()
  const list = await screen.findByRole('list', { name: 'Quién lo ha hecho' })
  const rows = () => within(list).getAllByRole('listitem').map((li) => li.textContent)
  expect(rows()).toHaveLength(3)
  expect(rows()[0]).toMatch(/30 nov · lo ha hecho 2 veces.*Flash/)
  expect(stat('Flash')).toHaveTextContent('1')
  await userEvent.click(screen.getByRole('button', { name: 'Ver los 4' }))
  expect(rows()).toHaveLength(4)
})

test('un miembro no ve Borrar bloque en el de otro', async () => {
  signIn()
  renderAt()
  await ready()
  openMenu()
  expect(screen.queryByRole('button', { name: 'Borrar bloque' })).not.toBeInTheDocument()
})

test.each([
  ['lo lleva', { id: 's1', active: true }, true],
  ['lo llevaba con la suscripción ya apagada', { id: 's1', active: false }, false],
  ['lleva otro', { id: 's2', active: true }, false],
])('quien %s: ¿puede borrar un bloque de ese rocódromo?', async (_, site, can) => {
  signIn()
  listMySites.mockResolvedValue([{ name: 'Rocódromo', ...site }])
  renderAt()
  await ready()
  await act(async () => {})
  openMenu()
  expect(screen.queryAllByRole('button', { name: 'Borrar bloque' })).toHaveLength(can ? 1 : 0)
  // Borrar sí; cambiar lo que hizo otro, no
  expect(edit()).not.toBeInTheDocument()
})

test('el autor borra el suyo: avisa de las repeticiones, hay que confirmar y vuelve a la lista', async () => {
  const user = userEvent.setup()
  signIn({ id: 'u9' })
  renderAt()
  await ready()
  openMenu()
  await user.click(screen.getByRole('button', { name: 'Borrar bloque' }))
  const sheet = await screen.findByRole('dialog', { name: '¿Borrar «Travesía»?' })
  expect(sheet).toHaveTextContent('Se perderán 12 repeticiones')
  expect(m.deleteProblem).not.toHaveBeenCalled()
  await user.click(within(sheet).getByRole('button', { name: 'Cancelar' }))
  expect(m.deleteProblem).not.toHaveBeenCalled()
  openMenu()
  await user.click(screen.getByRole('button', { name: 'Borrar bloque' }))
  await user.click(await screen.findByRole('button', { name: 'Confirmar borrado' }))
  expect(m.deleteProblem).toHaveBeenCalledWith('a')
  await vi.waitFor(() => expect(screen.getByTestId('ruta').textContent).toMatch(/^\/\?/))
})

test('si el borrado falla, lo dice y se queda', async () => {
  const user = userEvent.setup()
  signIn({ is_admin: true })
  m.deleteProblem.mockRejectedValueOnce(new Error('x'))
  renderAt()
  await ready()
  openMenu()
  await user.click(screen.getByRole('button', { name: 'Borrar bloque' }))
  await user.click(await screen.findByRole('button', { name: 'Confirmar borrado' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo borrar el bloque')
  expect(screen.getByTestId('ruta').textContent).toBe('/bloques/a')
})

test('al borrar un bloque con variantes se elige: dejarlas sueltas o borrarlas también', async () => {
  const user = userEvent.setup()
  signIn({ id: 'u9' })
  v.listVariants.mockResolvedValueOnce([{ id: 'v1', name: 'Sin pie', setter_grade: 5, setter_id: 'u9' }])
  renderAt()
  await ready()
  await screen.findByRole('link', { name: /Sin pie/ })
  openMenu()
  await user.click(screen.getByRole('button', { name: 'Borrar bloque' }))
  const sheet = await screen.findByRole('dialog', { name: '¿Borrar «Travesía»?' })
  expect(sheet).toHaveTextContent('tiene 1 variante')
  await user.click(within(sheet).getByRole('button', { name: 'Borrar también las variantes' }))
  await vi.waitFor(() => expect(m.deleteProblem).toHaveBeenCalledWith('v1'))
  expect(m.deleteProblem).toHaveBeenLastCalledWith('a')
})

test('un bloque de una pared antigua dice por qué no se puede apuntar', async () => {
  signIn()
  m.loadVersion.mockResolvedValue(oldWall)
  renderAt()
  expect(await screen.findByText(/Pared antigua/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: '¡Hecho!' })).toBeNull()
})
