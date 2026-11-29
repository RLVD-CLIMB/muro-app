import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const api = vi.hoisted(() => ({
  listVersions: vi.fn(),
  createVersion: vi.fn(async () => ({})),
  deleteVersion: vi.fn(async () => {}),
  publishVersion: vi.fn(async () => {}),
  deletePanel: vi.fn(async () => {}),
  updatePanelOffsets: vi.fn(async () => {}),
  saveHolds: vi.fn(async () => {}),
}))
const walls = vi.hoisted(() => ({ loadVersion: vi.fn() }))
vi.mock('../data/adminApi.ts', () => api)
vi.mock('../data/wallsApi.ts', () => ({
  panelImageUrl: (p: { image_path: string }) => `https://fotos.test/${p.image_path}`,
  loadVersion: walls.loadVersion,
}))
vi.mock('./HoldEditor.tsx', () => ({
  HoldEditor: (p: { data: { version: { id: string }; holds: unknown[] }; onSave: (c: unknown) => void; onClose: () => void }) => (
    <div>
      Editor de presas de {p.data.version.id} con {p.data.holds.length} presas
      <button type="button" onClick={() => p.onSave({ created: [], updated: [], deleted: [] })}>Guardar presas</button>
      <button type="button" onClick={p.onClose}>Cerrar editor de presas</button>
    </div>
  ),
}))
vi.mock('./LayoutEditor.tsx', () => ({
  LayoutEditor: (p: { panels: unknown[]; onSave: (o: unknown) => void }) => (
    <div>
      Editor con {p.panels.length} paneles
      <button type="button" onClick={() => p.onSave({ a: { offsetX: 0, offsetY: 0 } })}>Guardar editor</button>
    </div>
  ),
}))
vi.mock('./PanelWizard.tsx', () => ({
  PanelWizard: (p: { versionId: string; startPosition: number; onDone: () => void }) => (
    <div>
      Asistente para {p.versionId} en posición {p.startPosition}
      <button type="button" onClick={p.onDone}>Terminar asistente</button>
    </div>
  ),
}))

const { VersionsPage: Page } = await import('./VersionsPage.tsx')
const { MemoryRouter } = await import('react-router')
const VersionsPage = () => <MemoryRouter><Page /></MemoryRouter>

const panel = (id: string, position: number) => ({
  id, position, name: `Panel ${position}`, image_path: `v/${id}.jpg`, version_id: 'v', angle_deg: 0,
  width_px: 100, height_px: 100, grid_cols: 1, grid_rows: 1, px_per_step: 100, outline: [], offset_x: 0, offset_y: 0,
})
const draft = { id: 'v3', name: 'Muro de mayo', created_at: '2026-11-29', published_at: null, is_active: false, panels: [panel('a', 1), panel('b', 2)] }
const active = { id: 'v2', name: 'Muro de noviembre', created_at: '2026-11-01', published_at: '2026-11-02', is_active: true, panels: [panel('c', 1)] }
const old = { id: 'v1', name: 'Muro de mayo pasado', created_at: '2026-05-01', published_at: '2026-05-02', is_active: false, panels: [] }

beforeEach(() => {
  vi.clearAllMocks()
  api.listVersions.mockResolvedValue([draft, active, old])
})

describe('VersionsPage', () => {
  test('separa el borrador de las paredes publicadas', async () => {
    render(<VersionsPage />)
    const borrador = await screen.findByRole('region', { name: 'Pared en preparación' })
    expect(within(borrador).getByText('Muro de mayo')).toBeInTheDocument()
    expect(within(borrador).getAllByRole('img')).toHaveLength(2)
    const publicadas = screen.getByRole('region', { name: 'Paredes publicadas' })
    expect(within(publicadas).getByText('Muro de noviembre')).toBeInTheDocument()
    expect(within(publicadas).getByText('Actual')).toBeInTheDocument()
    expect(within(publicadas).queryByRole('button', { name: 'Añadir paneles' })).not.toBeInTheDocument()
  })

  test('con un borrador en marcha no se ofrece crear otra pared', async () => {
    render(<VersionsPage />)
    await screen.findByText('Muro de mayo')
    expect(screen.queryByRole('button', { name: 'Crear pared nueva' })).not.toBeInTheDocument()
  })

  test('sin borrador se puede crear una pared nueva', async () => {
    const user = userEvent.setup()
    api.listVersions.mockResolvedValue([active])
    render(<VersionsPage />)
    await user.type(await screen.findByLabelText('Nombre de la pared nueva'), 'Muro de enero')
    await user.click(screen.getByRole('button', { name: 'Crear pared nueva' }))
    expect(api.createVersion).toHaveBeenCalledWith('Muro de enero')
    expect(api.listVersions).toHaveBeenCalledTimes(2)
  })

  test('añadir panel abre el asistente detrás del último panel y vuelve al terminar', async () => {
    const user = userEvent.setup()
    render(<VersionsPage />)
    await user.click(await screen.findByRole('button', { name: 'Añadir paneles' }))
    expect(screen.getByText('Asistente para v3 en posición 3')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Terminar asistente' }))
    await waitFor(() => expect(api.listVersions).toHaveBeenCalledTimes(2))
    expect(await screen.findByText('Muro de mayo')).toBeInTheDocument()
  })

  test('publicar pide confirmación y avisa de que la actual pasa a Paredes Anteriores', async () => {
    const user = userEvent.setup()
    render(<VersionsPage />)
    await user.click(await screen.findByRole('button', { name: 'Publicar' }))
    expect(api.publishVersion).not.toHaveBeenCalled()
    expect(screen.getByText(/pasará a Paredes Anteriores/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Sí, publicar' }))
    expect(api.publishVersion).toHaveBeenCalledWith('v3')
  })

  test('con 2 o más paneles se pueden colocar, y se guardan las posiciones', async () => {
    const user = userEvent.setup()
    render(<VersionsPage />)
    await user.click(await screen.findByRole('button', { name: 'Colocar paneles' }))
    expect(screen.getByText('Editor con 2 paneles')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Guardar editor' }))
    expect(api.updatePanelOffsets).toHaveBeenCalledWith({ a: { offsetX: 0, offsetY: 0 } })
    expect(await screen.findByText('Muro de mayo')).toBeInTheDocument()
  })

  test('con un solo panel no hay nada que colocar', async () => {
    api.listVersions.mockResolvedValue([{ ...draft, panels: [draft.panels[0]] }])
    render(<VersionsPage />)
    await screen.findByText('Muro de mayo')
    expect(screen.queryByRole('button', { name: 'Colocar paneles' })).not.toBeInTheDocument()
  })

  test('marcar presas del borrador abre el editor con sus presas y guarda', async () => {
    const user = userEvent.setup()
    walls.loadVersion.mockResolvedValue({ version: { id: 'v3' }, panels: draft.panels, holds: [{}, {}] })
    render(<VersionsPage />)
    await user.click(await screen.findByRole('button', { name: 'Marcar presas' }))
    expect(walls.loadVersion).toHaveBeenCalledWith('v3')
    expect(await screen.findByText('Editor de presas de v3 con 2 presas')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Guardar presas' }))
    expect(api.saveHolds).toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Cerrar editor de presas' }))
    expect(await screen.findByText('Muro de mayo')).toBeInTheDocument()
  })

  test('la pared actual permite corregir presas; las antiguas no', async () => {
    const user = userEvent.setup()
    walls.loadVersion.mockResolvedValue({ version: { id: 'v2' }, panels: active.panels, holds: [] })
    render(<VersionsPage />)
    const buttons = await screen.findAllByRole('button', { name: 'Corregir presas' })
    expect(buttons).toHaveLength(1)
    await user.click(buttons[0]!)
    expect(walls.loadVersion).toHaveBeenCalledWith('v2')
  })

  test('un borrador sin paneles no se puede publicar', async () => {
    api.listVersions.mockResolvedValue([{ ...draft, panels: [] }])
    render(<VersionsPage />)
    expect(await screen.findByRole('button', { name: 'Publicar' })).toBeDisabled()
  })

  test('se puede borrar un panel del borrador, con confirmación', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<VersionsPage />)
    await user.click((await screen.findAllByRole('button', { name: /Borrar panel/ }))[0]!)
    expect(api.deletePanel).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }))
  })

  test('si publicar falla, muestra el motivo', async () => {
    const user = userEvent.setup()
    api.publishVersion.mockRejectedValueOnce(new Error('La versión no tiene paneles'))
    render(<VersionsPage />)
    await user.click(await screen.findByRole('button', { name: 'Publicar' }))
    await user.click(screen.getByRole('button', { name: 'Sí, publicar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('La versión no tiene paneles')
  })
})
