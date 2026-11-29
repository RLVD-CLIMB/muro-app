import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import type { Panel, WallData } from '../data/walls.ts'

const m = vi.hoisted(() => ({
  loadVersion: vi.fn(),
  saveProblem: vi.fn(async () => 'nuevo'),
  loadProblem: vi.fn(),
  profile: { id: 'u1', display_name: 'Yo', is_admin: false } as { id: string; display_name: string; is_admin: boolean },
}))
vi.mock('../data/wallsApi.ts', () => ({ loadVersion: m.loadVersion, panelImageUrl: () => 'blob:x' }))
vi.mock('../data/problems.ts', async (orig) => ({
  ...(await orig<typeof import('../data/problems.ts')>()),
  saveProblem: m.saveProblem,
  loadProblem: m.loadProblem,
}))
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
  version: { id: 'v1', name: 'Noviembre', created_at: '', published_at: '2026-11-01', is_active: true },
  panels: [panel],
  holds: [holdAt('h1', 100, 100), holdAt('h2', 500, 500), holdAt('h3', 900, 900)],
}

function renderAt(path: string) {
  const utils = render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={<p>Pantalla principal</p>} />
        <Route path="/bloques/nuevo" element={<ProblemEditorPage />} />
        <Route path="/bloques/:id/editar" element={<ProblemEditorPage />} />
      </Routes>
    </MemoryRouter>,
  )
  return utils
}

async function wallSvg() {
  const svg = (await screen.findByRole('img', { name: /Muro/ })) as unknown as SVGSVGElement
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 1000, right: 1000, bottom: 1000, x: 0, y: 0, toJSON: () => ({}) })
  return svg
}
function tap(svg: SVGSVGElement, x: number, y: number, times = 1) {
  for (let i = 0; i < times; i++) {
    fireEvent.pointerDown(svg, { clientX: x, clientY: y })
    fireEvent.pointerUp(svg, { clientX: x, clientY: y })
  }
}
const count = (role: string) => screen.getByTestId(`cuenta-${role}`).textContent

beforeEach(() => {
  vi.clearAllMocks()
  m.profile = { id: 'u1', display_name: 'Yo', is_admin: false }
  m.loadVersion.mockResolvedValue(wall)
})

describe('crear bloque', () => {
  test('tocar la misma presa recorre mano → pie → salida → top → nada', async () => {
    renderAt('/bloques/nuevo')
    const svg = await wallSvg()
    tap(svg, 100, 100)
    expect(count('hand')).toBe('1')
    tap(svg, 100, 100)
    expect(count('hand')).toBe('0')
    expect(count('foot')).toBe('1')
    tap(svg, 100, 100)
    expect(count('start')).toBe('1')
    tap(svg, 100, 100)
    expect(count('top')).toBe('1')
    tap(svg, 100, 100)
    expect(count('top')).toBe('0')
  })

  test('no deja seguir sin salida o sin top', async () => {
    const user = userEvent.setup()
    renderAt('/bloques/nuevo')
    const svg = await wallSvg()
    tap(svg, 100, 100, 3) // salida
    await user.click(screen.getByRole('button', { name: 'Siguiente' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Marca al menos una presa de top')
    expect(screen.queryByLabelText('Nombre')).not.toBeInTheDocument()
  })

  test('un bloque válido se guarda con sus roles, nombre, grado y regla de pies', async () => {
    const user = userEvent.setup()
    renderAt('/bloques/nuevo')
    const svg = await wallSvg()
    tap(svg, 100, 100, 3) // salida
    tap(svg, 500, 500, 1) // mano
    tap(svg, 900, 900, 4) // top
    await user.click(screen.getByRole('button', { name: 'Siguiente' }))
    await user.type(screen.getByLabelText('Nombre'), '  Travesía  ')
    await user.selectOptions(screen.getByLabelText('Grado'), '7A')
    await user.click(screen.getByLabelText('Pies libres'))
    await user.click(screen.getByRole('button', { name: 'Guardar bloque' }))
    expect(m.saveProblem).toHaveBeenCalledWith({
      id: undefined, name: '  Travesía  ', setterGrade: 10, description: '', feetRule: 'free',
      holds: expect.arrayContaining([
        { holdId: 'h1', role: 'start' }, { holdId: 'h2', role: 'hand' }, { holdId: 'h3', role: 'top' },
      ]),
    })
    expect(await screen.findByText('Pantalla principal')).toBeInTheDocument()
  })

  test('sin nombre avisa', async () => {
    const user = userEvent.setup()
    renderAt('/bloques/nuevo')
    const svg = await wallSvg()
    tap(svg, 100, 100, 3)
    tap(svg, 900, 900, 4)
    await user.click(screen.getByRole('button', { name: 'Siguiente' }))
    await user.click(screen.getByRole('button', { name: 'Guardar bloque' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Ponle nombre')
    expect(m.saveProblem).not.toHaveBeenCalled()
  })

  test('si la base rechaza el bloque, muestra el motivo', async () => {
    const user = userEvent.setup()
    m.saveProblem.mockRejectedValueOnce(new ProblemSaveError('Aún no hay ninguna pared publicada'))
    renderAt('/bloques/nuevo')
    const svg = await wallSvg()
    tap(svg, 100, 100, 3)
    tap(svg, 900, 900, 4)
    await user.click(screen.getByRole('button', { name: 'Siguiente' }))
    await user.type(screen.getByLabelText('Nombre'), 'X')
    await user.click(screen.getByRole('button', { name: 'Guardar bloque' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Aún no hay ninguna pared publicada')
  })

  test('sin pared publicada lo dice', async () => {
    m.loadVersion.mockResolvedValue(null)
    renderAt('/bloques/nuevo')
    expect(await screen.findByText(/Aún no hay ninguna pared publicada/)).toBeInTheDocument()
  })
})

describe('editar bloque', () => {
  const existing = {
    id: 'pr1', version_id: 'v1', setter_id: 'u1', name: 'Primero', setter_grade: 12, description: 'Sin talón',
    feet_rule: 'marked', roles: { h1: 'start', h3: 'top' },
  }

  test('carga sus presas y datos, y guarda con su id', async () => {
    const user = userEvent.setup()
    m.loadProblem.mockResolvedValue(existing)
    renderAt('/bloques/pr1/editar')
    await wallSvg()
    expect(count('start')).toBe('1')
    expect(count('top')).toBe('1')
    expect(m.loadVersion).toHaveBeenCalledWith('v1')
    await user.click(screen.getByRole('button', { name: 'Siguiente' }))
    expect(screen.getByLabelText('Nombre')).toHaveValue('Primero')
    expect(screen.getByLabelText('Grado')).toHaveValue('12')
    await user.click(screen.getByRole('button', { name: 'Guardar bloque' }))
    expect(m.saveProblem).toHaveBeenCalledWith(expect.objectContaining({ id: 'pr1', name: 'Primero', setterGrade: 12, description: 'Sin talón' }))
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
