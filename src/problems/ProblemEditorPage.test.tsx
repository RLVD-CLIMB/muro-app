import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import type { Panel, WallData } from '../data/walls.ts'
import { liftFinger } from '../test/finger.ts'
import { choose } from '../test/menu.ts'

const m = vi.hoisted(() => ({
  loadVersion: vi.fn(),
  saveProblem: vi.fn(async (_p: unknown) => 'nuevo'),
  loadProblem: vi.fn(),
  profile: { id: 'u1', display_name: 'Yo', is_admin: false } as { id: string; display_name: string; is_admin: boolean; guides_seen?: string[] },
}))
const basic = vi.hoisted(() => ({ value: true }))
vi.mock('../auth/useBasic.ts', () => ({ useBasic: () => basic.value }))
const paid = vi.hoisted(() => ({ value: null as null | object }))
vi.mock('../auth/usePaid.ts', () => ({ usePaid: () => paid.value }))
const activeWalls = vi.hoisted(() => ({ list: [] as { id: string; name: string; is_active: boolean }[] }))
vi.mock('../data/wallsApi.ts', () => ({ listPublishedWalls: async () => activeWalls.list, loadVersion: m.loadVersion, panelImageUrl: () => 'blob:x' }))
vi.mock('../data/problems.ts', async (orig) => ({
  ...(await orig<typeof import('../data/problems.ts')>()),
  saveProblem: m.saveProblem,
  loadProblem: m.loadProblem,
}))
const variants = vi.hoisted(() => ({ setProblemParent: vi.fn(async () => {}) }))
vi.mock('../data/variants.ts', () => variants)
vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => ({ profile: m.profile, session: {}, loading: false }) }))

const { ProblemEditorPage } = await import('./ProblemEditorPage.tsx')
const { ProblemSaveError } = await import('../data/problems.ts')

const panel: Panel = {
  id: 'p1', version_id: 'v1', position: 1, name: 'Frontal', angle_deg: 0, image_path: 'x',
  width_px: 1000, height_px: 1000, grid_cols: 10, grid_rows: 10, px_per_step: 100,
  outline: [{ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 1000, y: 1000 }, { x: 0, y: 1000 }], offset_x: 0, offset_y: 0,
}
const holdAt = (id: string, cx: number, cy: number) => ({ id, panelId: 'p1', kind: 'hold' as const, shape: { type: 'ellipse' as const, cx, cy, rx: 20, ry: 20, rot: 0 } })
const wall: WallData = {
  version: { id: 'v1', site_id: 's1', name: 'Noviembre', created_at: '', published_at: '2026-11-01', is_active: true, is_private: false, ends_on: null },
  panels: [panel],
  holds: [holdAt('h1', 100, 100), holdAt('h2', 300, 300), holdAt('h3', 500, 500), holdAt('h4', 900, 900)],
}
const P = { h1: [100, 100], h2: [300, 300], h3: [500, 500], h4: [900, 900] } as const

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={<p>Pantalla principal</p>} />
        <Route path="/bloques/nuevo" element={<ProblemEditorPage />} />
        <Route path="/bloques/:id/editar" element={<ProblemEditorPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

async function wallSvg() {
  const svg = (await screen.findByRole('img', { name: /Muro/ })) as unknown as SVGSVGElement
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 1000, right: 1000, bottom: 1000, x: 0, y: 0, toJSON: () => ({}) })
  return svg
}
function tap(svg: SVGSVGElement, hold: keyof typeof P) {
  const [x, y] = P[hold]
  fireEvent.pointerDown(svg, { clientX: x, clientY: y })
  fireEvent.pointerUp(svg, { clientX: x, clientY: y })
}
const palette = () => screen.getByRole('group', { name: 'Tipo de presa' })
const role = (name: string) => within(palette()).getByRole('button', { name: new RegExp(`^${name}`) })
const count = (r: string) => screen.getByTestId(`cuenta-${r}`).textContent

beforeEach(() => {
  vi.clearAllMocks()
  m.profile = { id: 'u1', display_name: 'Yo', is_admin: false }
  m.loadVersion.mockResolvedValue(wall)
})

test('sin la Básica no se crea: se dice cómo tenerla, y con las cuentas de pago se pide', () => {
  basic.value = false
  const { unmount } = renderAt('/bloques/nuevo')
  expect(screen.getByRole('heading', { name: 'Para crear hace falta la Básica' })).toBeInTheDocument()
  expect(screen.getByText(/ahora no cuesta nada/)).toBeInTheDocument()
  unmount()
  paid.value = {}
  renderAt('/bloques/nuevo')
  expect(screen.getByText(/Pídela desde tu suscripción/)).toBeInTheDocument()
  expect(screen.queryByText(/no cuesta nada/)).toBeNull()
  basic.value = true
  paid.value = null
})

describe('marcar presas con la paleta', () => {
  test('empieza con Salida marcada: tocar una presa la marca como salida', async () => {
    renderAt('/bloques/nuevo')
    const svg = await wallSvg()
    expect(role('Salida')).toHaveAttribute('aria-pressed', 'true')
    tap(svg, 'h1')
    expect(count('start')).toBe('1')
    expect(count('hand')).toBe('0')
  })

  test('eliges un tipo y marcas todas las presas de ese tipo; luego otro', async () => {
    const user = userEvent.setup()
    renderAt('/bloques/nuevo')
    const svg = await wallSvg()
    await user.click(role('Salida'))
    expect(role('Salida')).toHaveAttribute('aria-pressed', 'true')
    tap(svg, 'h1')
    tap(svg, 'h2')
    await user.click(role('Mano'))
    tap(svg, 'h3')
    await user.click(role('Top'))
    tap(svg, 'h4')
    expect(count('start')).toBe('2')
    expect(count('hand')).toBe('1')
    expect(count('top')).toBe('1')
  })

  test('tocar otra vez con el mismo tipo desmarca; con otro tipo, lo cambia', async () => {
    const user = userEvent.setup()
    renderAt('/bloques/nuevo')
    const svg = await wallSvg()
    await user.click(role('Mano'))
    tap(svg, 'h1')
    tap(svg, 'h1')
    expect(count('hand')).toBe('0')
    tap(svg, 'h1')
    await user.click(role('Pie'))
    tap(svg, 'h1')
    expect(count('hand')).toBe('0')
    expect(count('foot')).toBe('1')
  })
})

describe('Guardar Bloque', () => {
  async function markValid(user: ReturnType<typeof userEvent.setup>) {
    const svg = await wallSvg()
    await user.click(role('Salida'))
    tap(svg, 'h1')
    await user.click(role('Mano'))
    tap(svg, 'h3')
    await user.click(role('Top'))
    tap(svg, 'h4')
  }

  test('abre una ventana para publicar o guardar como borrador', async () => {
    const user = userEvent.setup()
    renderAt('/bloques/nuevo')
    await wallSvg()
    await user.click(screen.getByRole('button', { name: 'Guardar Bloque' }))
    const dialog = screen.getByRole('dialog', { name: 'Guardar bloque' })
    expect(within(dialog).getByRole('button', { name: 'Publicar bloque' })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Guardar como borrador' })).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Seguir editando' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  test('publicar guarda el bloque completo y vuelve a la principal', async () => {
    const user = userEvent.setup()
    renderAt('/bloques/nuevo')
    await markValid(user)
    await user.click(screen.getByRole('button', { name: 'Guardar Bloque' }))
    const dialog = screen.getByRole('dialog')
    await user.type(within(dialog).getByLabelText('Nombre'), 'Travesía')
    await choose(user, 'Grado', '7A', dialog)
    // Sin pies marcados sale ya «Pies libres»
    expect(within(dialog).getByRole('button', { name: 'Libres' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(within(dialog).getByRole('button', { name: 'Publicar bloque' }))
    expect(m.saveProblem).toHaveBeenCalledWith({
      id: undefined, name: 'Travesía', setterGrade: 10, description: '', feetRule: 'free', noSharing: false, draft: false,
      holds: expect.arrayContaining([{ holdId: 'h1', role: 'start' }, { holdId: 'h3', role: 'hand' }, { holdId: 'h4', role: 'top' }]),
    })
    expect(await screen.findByText('Pantalla principal')).toBeInTheDocument()
  })

  test('con un pie marcado sale «Solo pies marcados», y se puede cambiar', async () => {
    const user = userEvent.setup()
    renderAt('/bloques/nuevo')
    const svg = await wallSvg()
    await user.click(role('Pie'))
    tap(svg, 'h2')
    await user.click(screen.getByRole('button', { name: 'Guardar Bloque' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('button', { name: 'Solo los marcados' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(within(dialog).getByRole('button', { name: 'Libres' }))
    expect(within(dialog).getByRole('button', { name: 'Libres' })).toHaveAttribute('aria-pressed', 'true')
  })

  test('publicar sin top avisa y no guarda', async () => {
    const user = userEvent.setup()
    renderAt('/bloques/nuevo')
    const svg = await wallSvg()
    await user.click(role('Salida'))
    tap(svg, 'h1')
    await user.click(screen.getByRole('button', { name: 'Guardar Bloque' }))
    const dialog = screen.getByRole('dialog')
    await user.type(within(dialog).getByLabelText('Nombre'), 'X')
    await user.click(within(dialog).getByRole('button', { name: 'Publicar bloque' }))
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Marca al menos una presa de top')
    expect(m.saveProblem).not.toHaveBeenCalled()
  })

  test('publicar sin nombre avisa', async () => {
    const user = userEvent.setup()
    renderAt('/bloques/nuevo')
    await markValid(user)
    await user.click(screen.getByRole('button', { name: 'Guardar Bloque' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Publicar bloque' }))
    expect(within(screen.getByRole('dialog')).getByRole('alert')).toHaveTextContent('Ponle nombre')
    expect(m.saveProblem).not.toHaveBeenCalled()
  })

  test('guardar como borrador funciona aunque esté a medias', async () => {
    const user = userEvent.setup()
    renderAt('/bloques/nuevo')
    const svg = await wallSvg()
    await user.click(role('Salida'))
    tap(svg, 'h1')
    await user.click(screen.getByRole('button', { name: 'Guardar Bloque' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Guardar como borrador' }))
    expect(m.saveProblem).toHaveBeenCalledWith(expect.objectContaining({
      draft: true, holds: [{ holdId: 'h1', role: 'start' }],
    }))
    expect(await screen.findByText('Pantalla principal')).toBeInTheDocument()
  })

  test('si la base rechaza el bloque, muestra el motivo en la ventana', async () => {
    const user = userEvent.setup()
    m.saveProblem.mockRejectedValueOnce(new ProblemSaveError('No hay ninguna pared activa'))
    renderAt('/bloques/nuevo')
    await markValid(user)
    await user.click(screen.getByRole('button', { name: 'Guardar Bloque' }))
    const dialog = screen.getByRole('dialog')
    await user.type(within(dialog).getByLabelText('Nombre'), 'X')
    await user.click(within(dialog).getByRole('button', { name: 'Publicar bloque' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('No hay ninguna pared activa')
  })
})

describe('estados de la pared', () => {
  test('sin pared activa lo dice', async () => {
    m.loadVersion.mockResolvedValue(null)
    renderAt('/bloques/nuevo')
    expect(await screen.findByText(/No hay ninguna pared activa/)).toBeInTheDocument()
  })

  test('si la pared no tiene presas marcadas, lo dice (y al admin le ofrece Administración)', async () => {
    m.loadVersion.mockResolvedValue({ ...wall, holds: [] })
    const { unmount } = renderAt('/bloques/nuevo')
    expect(await screen.findByText(/El admin aún no ha marcado las presas/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Administración/ })).not.toBeInTheDocument()
    unmount()
    m.profile = { ...m.profile, is_admin: true }
    renderAt('/bloques/nuevo')
    expect(await screen.findByRole('link', { name: /Administración/ })).toBeInTheDocument()
  })
})

describe('editar', () => {
  const existing = {
    id: 'pr1', version_id: 'v1', setter_id: 'u1', name: 'Primero', setter_grade: 12, description: 'Sin talón',
    feet_rule: 'marked', is_draft: true, roles: { h1: 'start', h4: 'top' },
  }

  test('un borrador propio se carga y se puede publicar', async () => {
    const user = userEvent.setup()
    m.loadProblem.mockResolvedValue(existing)
    renderAt('/bloques/pr1/editar')
    await wallSvg()
    expect(count('start')).toBe('1')
    expect(count('top')).toBe('1')
    await user.click(screen.getByRole('button', { name: 'Guardar Bloque' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByLabelText('Nombre')).toHaveValue('Primero')
    expect(within(dialog).getByText(/Ahora es un borrador/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Publicar bloque' }))
    expect(m.saveProblem).toHaveBeenCalledWith(expect.objectContaining({ id: 'pr1', draft: false, setterGrade: 12 }))
  })

  test('un borrador sin nombre propio deja el campo vacío y publicar lo pide', async () => {
    const user = userEvent.setup()
    m.loadProblem.mockResolvedValue({ ...existing, name: 'Borrador', is_draft: true, roles: { h1: 'start', h4: 'top' } })
    renderAt('/bloques/b1/editar')
    await wallSvg()
    await user.click(screen.getByRole('button', { name: 'Guardar Bloque' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByLabelText('Nombre')).toHaveValue('')
    await user.click(within(dialog).getByRole('button', { name: 'Publicar bloque' }))
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Ponle nombre')
    expect(m.saveProblem).not.toHaveBeenCalled()
  })

  test('quien no es autor ni admin no puede editarlo', async () => {
    m.loadProblem.mockResolvedValue({ ...existing, setter_id: 'otro' })
    renderAt('/bloques/pr1/editar')
    expect(await screen.findByText('Solo el autor o el admin pueden editar este bloque')).toBeInTheDocument()
  })

  test('un bloque de una pared anterior no se edita', async () => {
    m.loadProblem.mockResolvedValue(existing)
    m.loadVersion.mockResolvedValue({ ...wall, version: { ...wall.version, is_active: false } })
    renderAt('/bloques/pr1/editar')
    expect(await screen.findByText(/pared anterior/)).toBeInTheDocument()
  })
})

test('la primera vez, la guía explica cómo se crea un bloque', async () => {
  m.profile.guides_seen = []
  renderAt('/bloques/nuevo')
  expect(await screen.findByRole('dialog', { name: 'Di qué presa es' }, { timeout: 3000 })).toHaveTextContent('1 de 3')
})

test('al editar un bloque no hay guía', async () => {
  m.profile.guides_seen = []
  m.loadProblem.mockResolvedValue({ id: 'pr1', version_id: 'v1', setter_id: 'u1', name: 'X', setter_grade: 4, description: '', feet_rule: 'marked', no_sharing: false, is_draft: false, roles: { h1: 'start', h2: 'top' } })
  renderAt('/bloques/pr1/editar')
  await wallSvg()
  await act(() => new Promise((done) => setTimeout(done, 1100)))
  expect(screen.queryByRole('dialog')).toBeNull()
})

describe('salir con presas marcadas', () => {
  async function marked() {
    const user = userEvent.setup()
    renderAt('/bloques/nuevo')
    const svg = await wallSvg()
    await user.click(screen.getByRole('button', { name: /Salida/ }))
    tap(svg, 'h1')
    return user
  }
  const dialog = () => screen.getByRole('dialog', { name: '¿Salir sin publicar?' })

  test('sin nada marcado, Cancelar y las pestañas salen sin preguntar', async () => {
    const user = userEvent.setup()
    renderAt('/bloques/nuevo')
    await wallSvg()
    expect(screen.getAllByRole('link').map((a) => a.textContent)).toEqual(['Bloques', 'Crear', 'Comunidad', 'Entreno'])
    await user.click(screen.getByRole('link', { name: 'Bloques' }))
    expect(screen.getByText('Pantalla principal')).toBeInTheDocument()
  })

  test('una pestaña pregunta; «Seguir editando» no sale ni pierde nada', async () => {
    const user = await marked()
    await user.click(screen.getByRole('link', { name: 'Bloques' }))
    expect(dialog()).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Seguir editando' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(count('start')).toBe('1')
    expect(m.saveProblem).not.toHaveBeenCalled()
  })

  test('«Guardar en borradores» guarda y va adonde se iba', async () => {
    const user = await marked()
    await user.click(screen.getByRole('link', { name: 'Bloques' }))
    await user.click(screen.getByRole('button', { name: 'Guardar en borradores' }))
    expect(m.saveProblem).toHaveBeenCalledWith(expect.objectContaining({ draft: true, holds: [{ holdId: 'h1', role: 'start' }] }))
    expect(await screen.findByText('Pantalla principal')).toBeInTheDocument()
  })

  test('Cancelar pregunta lo mismo; «Eliminar» sale sin guardar', async () => {
    const user = await marked()
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))
    await user.click(within(dialog()).getByRole('button', { name: 'Eliminar' }))
    expect(m.saveProblem).not.toHaveBeenCalled()
  })

  test('si no se puede guardar el borrador, lo dice y no sale', async () => {
    const user = await marked()
    m.saveProblem.mockRejectedValueOnce(new Error('x'))
    await user.click(screen.getByRole('link', { name: 'Comunidad' }))
    await user.click(screen.getByRole('button', { name: 'Guardar en borradores' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo guardar el bloque')
    expect(screen.queryByText('Pantalla principal')).not.toBeInTheDocument()
  })
})

test('crear una variante parte de las presas del bloque principal y la cuelga de él al guardar', async () => {
  const user = userEvent.setup()
  m.loadProblem.mockResolvedValue({ id: 'base', version_id: 'v1', parent_id: null, setter_grade: 7, no_sharing: false, roles: { h1: 'start', h4: 'top' } })
  m.saveProblem.mockResolvedValue('nuevo')
  renderAt('/bloques/nuevo?variante=base')
  await wallSvg()
  await vi.waitFor(() => expect(count('start')).toBe('1'))
  expect(count('top')).toBe('1')
  await user.click(screen.getByRole('button', { name: 'Guardar Bloque' }))
  await user.type(screen.getByLabelText(/Nombre/), 'Sin pie')
  await user.click(screen.getByRole('button', { name: 'Publicar bloque' }))
  await vi.waitFor(() => expect(variants.setProblemParent).toHaveBeenCalledWith('nuevo', 'base'))
})

describe('varias paredes activas', () => {
  afterEach(() => { activeWalls.list = [] })

  test('el bloque nuevo deja elegir la pared', async () => {
    const user = userEvent.setup()
    activeWalls.list = [{ id: 'v1', name: 'Noviembre', is_active: true }, { id: 'v2', name: 'Plafón', is_active: true }]
    renderAt('/bloques/nuevo')
    await wallSvg()
    await user.click(screen.getByRole('button', { name: /Noviembre/ }))
    await user.click(await screen.findByRole('button', { name: 'Plafón' }))
    await screen.findByRole('img', { name: /Muro/ })
    expect(m.loadVersion).toHaveBeenLastCalledWith('v2')
  })
})

test('Deshacer quita la última presa marcada, y solo está cuando hay algo que deshacer', async () => {
  const user = userEvent.setup()
  renderAt('/bloques/nuevo')
  const svg = await wallSvg()
  expect(screen.queryByRole('button', { name: 'Deshacer' })).not.toBeInTheDocument()
  tap(svg, 'h1')
  tap(svg, 'h2')
  await user.click(screen.getByRole('button', { name: 'Deshacer' }))
  expect(count('start')).toBe('1')
  tap(svg, 'h1') // la quita
  await user.click(screen.getByRole('button', { name: 'Deshacer' }))
  expect(count('start')).toBe('1')
  await user.click(screen.getByRole('button', { name: 'Deshacer' }))
  expect(count('start')).toBe('0')
  expect(screen.queryByRole('button', { name: 'Deshacer' })).not.toBeInTheDocument()
})

test('con el dedo, un toque marca; un doble toque acerca o vuelve y deja las presas como estaban', async () => {
  const user = userEvent.setup()
  renderAt('/bloques/nuevo')
  const svg = await wallSvg()
  const touch = { clientX: 100, clientY: 100, pointerId: 1, pointerType: 'touch', isPrimary: true }
  const finger = (at: Element = svg) => { fireEvent.pointerDown(at, touch); fireEvent.pointerUp(at, touch); liftFinger(at) }
  const twice = () => {
    finger()
    expect(count('start')).toBe('2')
    finger(svg.querySelector('[data-hold="h1"] ellipse')!) // cae sobre el contorno recién dibujado, que se va al deshacer
    expect(count('start')).toBe('1')
  }
  const settle = () => act(() => new Promise((r) => setTimeout(r, 400)))
  const whole = () => screen.queryByRole('button', { name: 'Ver todo' })
  tap(svg, 'h2')
  twice()
  await settle()
  expect(whole()).toBeInTheDocument()
  twice()
  await settle()
  expect(whole()).not.toBeInTheDocument()
  twice()
  await settle()
  await user.click(whole()!)
  await waitFor(() => expect(whole()).not.toBeInTheDocument())
})
