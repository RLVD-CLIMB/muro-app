import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const api = vi.hoisted(() => ({
  listVersions: vi.fn(),
  setWallEnd: vi.fn(async (..._a: unknown[]) => {}),
  createVersion: vi.fn(async () => ({})),
  deleteVersion: vi.fn(async () => ({ photosLeft: 0 })),
  publishVersion: vi.fn(async () => {}),
  deletePanel: vi.fn(async () => ({ photosLeft: 0 })),
  updatePanelOffsets: vi.fn(async () => {}),
  saveHolds: vi.fn(async () => {}),
  setVersionActive: vi.fn(async () => {}),
  setWallPrivacy: vi.fn(async () => {}),
  wallDeletionSummary: vi.fn(async () => ({ problems: 5, drafts: 2, ascents: 7 })),
  deleteWall: vi.fn(async () => ({ photosLeft: 0 })),
}))
const sites = vi.hoisted(() => ({
  listSites: vi.fn(async () => [{ id: 's1', name: 'Muro del grupo', kind: 'rocodromo', is_private: true, lat: null, lng: null, status: 'aprobado', group_id: null }]),
  updateSite: vi.fn(async () => {}),
  renameWall: vi.fn(async () => {}),
  spacedCode: (c: string) => c.replace(/(...)/, '$1 '),
  listWallCodes: vi.fn(async () => [{ version_id: 'v2', code: '123456' }]),
  rotateWallCode: vi.fn(async () => {}),
}))
vi.mock('../data/sites.ts', () => sites)
const siteAdmin = vi.hoisted(() => ({
  listAdminsOf: vi.fn(async () => [] as { id: string; since: string }[]),
  changeSiteAdmins: vi.fn(async (..._a: unknown[]) => {}),
  renameSite: vi.fn(async (..._a: unknown[]) => {}),
  listSitePeople: vi.fn(async () => [
    { id: 'u1', name: 'Nerea', walls: ['Muro de noviembre'], since: '2026-01-12T10:00:00Z' },
    { id: 'u2', name: 'Asier', walls: [], since: '2026-01-13T10:00:00Z' },
  ]),
  removeFromSite: vi.fn(async (..._a: unknown[]) => {}),
}))
vi.mock('../data/siteAdmin.ts', () => siteAdmin)
const person = vi.hoisted(() => (id: string, name: string, over = {}) => ({ id, name, isAdmin: false, isGeneric: false, isOwner: false, joinedAt: '2026-02-01T10:00:00Z', problems: 0, firstName: null, lastName: null, nickname: null, isCoach: false, isSelfCoached: false, ...over }))
vi.mock('../data/members.ts', () => ({ listMembers: async () => [person('yo', 'Ana', { isAdmin: true, isOwner: true }), person('i', 'Iker'), person('j', 'Jon'), person('n', 'Nerea')] }))
vi.mock('../data/subscriptions.ts', () => ({ listSubscriptions: async () => new Map([['i', ['basica', 'sitio']], ['j', ['basica']], ['n', ['basica']]]) }))
const requestOfSite = vi.hoisted(() => vi.fn(async (..._a: unknown[]) => null as unknown))
vi.mock('../data/siteRequests.ts', () => ({ requestOfSite }))
const createInviteLink = vi.hoisted(() => vi.fn(async (..._a: unknown[]) => 'https://app.test/llevar-rocodromo#abc'))
vi.mock('../data/siteInvites.ts', () => ({ createInviteLink }))
const me = vi.hoisted(() => ({ profile: { id: 'yo', is_owner: true, is_admin: true } }))
vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => me }))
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
const { MemoryRouter, Route, Routes } = await import('react-router')
const VersionsPage = () => (
  <MemoryRouter initialEntries={['/admin/paredes/s1']}><Routes><Route path="/admin/paredes/:siteId" element={<Page />} /></Routes></MemoryRouter>
)

type Scope = Pick<typeof screen, 'findByRole'>
/** Las acciones de cada pared viven en su «⋯»; por defecto, la del borrador */
async function openActions(user: ReturnType<typeof userEvent.setup>, wall = 'Muro de mayo', scope: Scope = screen) {
  await user.click(await scope.findByRole('button', { name: `Acciones de ${wall}` }))
}
async function action(user: ReturnType<typeof userEvent.setup>, name: string, wall?: string, scope: Scope = screen) {
  await openActions(user, wall, scope)
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name }))
}

const panel = (id: string, position: number) => ({
  id, position, name: `Panel ${position}`, image_path: `v/${id}.jpg`, version_id: 'v', angle_deg: 0,
  width_px: 100, height_px: 100, grid_cols: 1, grid_rows: 1, px_per_step: 100, outline: [], offset_x: 0, offset_y: 0,
})
const draft = { is_private: true, id: 'v3', site_id: 's1', name: 'Muro de mayo', created_at: '2026-11-29', published_at: null, is_active: false, panels: [panel('a', 1), panel('b', 2)] }
const active = { is_private: true, id: 'v2', site_id: 's1', name: 'Muro de noviembre', created_at: '2026-11-01', published_at: '2026-11-02', is_active: true, panels: [panel('c', 1)] }
const old = { is_private: true, id: 'v1', site_id: 's1', name: 'Muro de mayo pasado', created_at: '2026-05-01', published_at: '2026-05-02', is_active: false, panels: [] }

beforeEach(() => {
  vi.clearAllMocks()
  me.profile = { id: 'yo', is_owner: true, is_admin: true }
  api.listVersions.mockResolvedValue([draft, active, old])
})

describe('VersionsPage', () => {
  test('separa el borrador de las paredes publicadas', async () => {
    render(<VersionsPage />)
    const borrador = await screen.findByRole('region', { name: 'Pared en preparación' })
    expect(within(borrador).getByText('Muro de mayo')).toBeInTheDocument()
    const publicadas = screen.getByRole('region', { name: 'Paredes publicadas' })
    expect(within(publicadas).getByRole('heading', { name: 'Paredes activas 1' })).toBeInTheDocument()
    expect(within(publicadas).getByText('Muro de noviembre')).toBeInTheDocument()
    expect(within(publicadas).getByRole('switch', { name: 'Activa: Muro de noviembre' })).toBeChecked()
  })

  test('con un borrador en marcha se puede crear otro: hay varios a la vez y se publican de uno en uno', async () => {
    const user = userEvent.setup()
    const otro = { ...draft, id: 'v4', name: 'Muro de junio', panels: [panel('d', 1)] }
    api.listVersions.mockResolvedValue([otro, draft, active])
    render(<VersionsPage />)
    await screen.findByRole('region', { name: 'Borrador «Muro de mayo»' })
    const a = screen.getByRole('region', { name: 'Borrador «Muro de mayo»' })
    const b = screen.getByRole('region', { name: 'Borrador «Muro de junio»' })
    await action(user, 'Publicar', 'Muro de junio', within(b))
    expect(within(a).queryByText(/quedará activa/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Sustituir' }))
    expect(api.publishVersion).toHaveBeenCalledWith('v4')
    expect(api.publishVersion).toHaveBeenCalledTimes(1)
  })

  test('sin borrador se puede crear una pared nueva', async () => {
    const user = userEvent.setup()
    api.listVersions.mockResolvedValue([active])
    render(<VersionsPage />)
    await user.click(await screen.findByRole('button', { name: '+ Pared nueva' }))
    await user.type(screen.getByLabelText('Nombre de la pared nueva'), 'Muro de enero')
    await user.click(screen.getByRole('button', { name: 'Crear pared nueva' }))
    expect(api.createVersion).toHaveBeenCalledWith('Muro de enero', 's1', true)
    expect(api.listVersions).toHaveBeenCalledTimes(2)
  })

  test('si la pared de ahora es pública, la página se abre en Público y la nueva nace pública', async () => {
    const user = userEvent.setup()
    api.listVersions.mockResolvedValue([{ ...active, is_private: false }, old])
    render(<VersionsPage />)
    expect(await screen.findByRole('button', { name: 'Público' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Muro de noviembre')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '+ Pared nueva' }))
    await user.type(screen.getByLabelText('Nombre de la pared nueva'), 'Muro de enero')
    await user.click(screen.getByRole('button', { name: 'Crear pared nueva' }))
    expect(api.createVersion).toHaveBeenCalledWith('Muro de enero', 's1', false)
  })

  test.each([
    [true, true, 'Quien ya entraba entra también en la nueva, y el cartel de siempre sigue valiendo.'],
    [false, true, 'Ojo: la de ahora es pública y esta es privada. Solo la verá quien tenga su código.'],
    [true, false, 'Ojo: la de ahora es privada y esta es pública. La verá cualquiera, sin código.'],
  ])('al sustituir dice quién verá la nueva (de ahora privada: %s, nueva privada: %s)', async (now, next, text) => {
    const user = userEvent.setup()
    api.listVersions.mockResolvedValue([{ ...draft, is_private: next }, { ...active, is_private: now }])
    render(<VersionsPage />)
    await user.click(await screen.findByRole('button', { name: next ? /Privado/ : 'Público' }))
    await action(user, 'Publicar')
    expect(screen.getByRole('dialog')).toHaveTextContent(text)
  })

  test('de pública a pública no hay nada que avisar', async () => {
    const user = userEvent.setup()
    api.listVersions.mockResolvedValue([{ ...draft, is_private: false }, { ...active, is_private: false }])
    render(<VersionsPage />)
    await action(user, 'Publicar')
    expect(screen.getByRole('dialog')).not.toHaveTextContent(/Ojo|cartel/)
  })

  test('volver a activar una antigua avisa igual', async () => {
    const user = userEvent.setup()
    api.listVersions.mockResolvedValue([active, old])
    render(<VersionsPage />)
    await user.click(await screen.findByRole('switch', { name: 'Activa: Muro de mayo pasado' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('Quien ya entraba entra también en la nueva, y el cartel de siempre sigue valiendo.')
  })

  test('añadir panel abre el asistente detrás del último panel y vuelve al terminar', async () => {
    const user = userEvent.setup()
    render(<VersionsPage />)
    await action(user, 'Añadir caras')
    expect(screen.getByText('Asistente para v3 en posición 3')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Terminar asistente' }))
    await waitFor(() => expect(api.listVersions).toHaveBeenCalledTimes(2))
    expect(await screen.findByText('Muro de mayo')).toBeInTheDocument()
  })

  test('publicar pide confirmación y avisa de que la actual pasa a Paredes Anteriores', async () => {
    const user = userEvent.setup()
    render(<VersionsPage />)
    await action(user, 'Publicar')
    expect(api.publishVersion).not.toHaveBeenCalled()
    expect(screen.getByText(/sustituye a la pared de ahora/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Sustituir' }))
    expect(api.publishVersion).toHaveBeenCalledWith('v3')
  })

  test('con 2 o más paneles se pueden colocar, y se guardan las posiciones', async () => {
    const user = userEvent.setup()
    render(<VersionsPage />)
    await action(user, 'Colocar paneles')
    expect(screen.getByText('Editor con 2 paneles')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Guardar editor' }))
    expect(api.updatePanelOffsets).toHaveBeenCalledWith({ a: { offsetX: 0, offsetY: 0 } })
    expect(await screen.findByText('Muro de mayo')).toBeInTheDocument()
  })

  test('con un solo panel no hay nada que colocar', async () => {
    api.listVersions.mockResolvedValue([{ ...draft, panels: [draft.panels[0]] }])
    render(<VersionsPage />)
    await openActions(userEvent.setup())
    expect(screen.getByRole('button', { name: 'Marcar presas' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Colocar paneles' })).not.toBeInTheDocument()
  })

  test('marcar presas del borrador abre el editor con sus presas y guarda', async () => {
    const user = userEvent.setup()
    walls.loadVersion.mockResolvedValue({ version: { id: 'v3' }, panels: draft.panels, holds: [{}, {}] })
    render(<VersionsPage />)
    await action(user, 'Marcar presas')
    expect(walls.loadVersion).toHaveBeenCalledWith('v3')
    expect(await screen.findByText('Editor de presas de v3 con 2 presas')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Guardar presas' }))
    expect(api.saveHolds).toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Cerrar editor de presas' }))
    expect(await screen.findByText('Muro de mayo')).toBeInTheDocument()
  })

  test('arriba se elige si se ven las paredes públicas o las privadas del sitio', async () => {
    const user = userEvent.setup()
    api.listVersions.mockResolvedValue([active, { ...old, id: 'v9', name: 'Muro abierto', is_private: false, is_active: true }])
    render(<VersionsPage />)
    await screen.findByText('Muro de noviembre')
    expect(screen.queryByText('Muro abierto')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Público' }))
    expect(screen.getByText('Muro abierto')).toBeInTheDocument()
    expect(screen.queryByText('Muro de noviembre')).not.toBeInTheDocument()
    // Las públicas no piden código: sin pestañas de Paredes y Acceso
    expect(screen.queryByRole('group', { name: 'Apartados' })).not.toBeInTheDocument()
  })

  test.each([
    ['pública', true, /¿Hacer pública «Muro de noviembre»\?.*sin código.*sin cuenta/],
    ['privada', false, /¿Hacer privada «Muro de noviembre»\?.*Dejarán de verla.*código/],
  ])('hacer %s una pared publicada dice antes qué pasa, y solo entonces la cambia', async (to, isPrivate, says) => {
    const user = userEvent.setup()
    api.listVersions.mockResolvedValue([{ ...active, is_private: isPrivate }])
    render(<VersionsPage />)
    if (!isPrivate) await user.click(await screen.findByRole('button', { name: 'Público' }))
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    await action(user, `Hacer ${to}`, 'Muro de noviembre')
    expect(confirm).toHaveBeenCalledWith(expect.stringMatching(says))
    expect(api.setWallPrivacy).not.toHaveBeenCalled()
    await action(user, `Hacer ${to}`, 'Muro de noviembre')
    expect(api.setWallPrivacy).toHaveBeenCalledWith('v2', !isPrivate)
  })

  test('un borrador cambia sin preguntar: todavía no lo ve nadie', async () => {
    const user = userEvent.setup()
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    confirm.mockClear()
    render(<VersionsPage />)
    await action(user, 'Hacer pública')
    expect(confirm).not.toHaveBeenCalled()
    expect(api.setWallPrivacy).toHaveBeenCalledWith('v3', false)
  })

  test('la pared actual permite corregir presas; las antiguas no', async () => {
    const user = userEvent.setup()
    walls.loadVersion.mockResolvedValue({ version: { id: 'v2' }, panels: active.panels, holds: [] })
    render(<VersionsPage />)
    const publicadas = await screen.findByRole('region', { name: 'Paredes publicadas' })
    await openActions(user, 'Muro de mayo pasado', within(publicadas))
    expect(screen.queryByRole('button', { name: 'Corregir presas' })).not.toBeInTheDocument()
    await user.keyboard('{Escape}')
    await action(user, 'Corregir presas', 'Muro de noviembre', within(publicadas))
    expect(walls.loadVersion).toHaveBeenCalledWith('v2')
  })

  test('la pared actual permite añadir caras y colocar paneles; las antiguas no', async () => {
    const user = userEvent.setup()
    render(<VersionsPage />)
    const publicadas = await screen.findByRole('region', { name: 'Paredes publicadas' })
    await action(user, 'Añadir caras', 'Muro de noviembre', within(publicadas))
    expect(await screen.findByText(/Asistente para v2/)).toBeInTheDocument()
  })

  test('un borrador sin paneles no se puede publicar', async () => {
    api.listVersions.mockResolvedValue([{ ...draft, panels: [] }])
    render(<VersionsPage />)
    await openActions(userEvent.setup())
    expect(screen.getByRole('button', { name: 'Añadir caras' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Publicar' })).not.toBeInTheDocument()
  })

  test('se puede borrar un panel del borrador, con confirmación', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<VersionsPage />)
    await openActions(user)
    await user.click(screen.getAllByRole('button', { name: /Borrar panel/ })[0]!)
    expect(api.deletePanel).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }))
  })

  test('si la foto del panel borrado no se puede eliminar, avisa', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    api.deletePanel.mockResolvedValueOnce({ photosLeft: 1 })
    render(<VersionsPage />)
    await openActions(user)
    await user.click(screen.getAllByRole('button', { name: /Borrar panel/ })[0]!)
    expect(await screen.findByRole('alert')).toHaveTextContent('Panel borrado, pero su foto no se pudo eliminar.')
  })

  test.each([
    [1, 'Borrador borrado, pero 1 foto no se pudo eliminar.'],
    [2, 'Borrador borrado, pero 2 fotos no se pudieron eliminar.'],
  ])('si al borrar el borrador quedan %i fotos, avisa', async (photosLeft, message) => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    api.deleteVersion.mockResolvedValueOnce({ photosLeft })
    render(<VersionsPage />)
    await openActions(user)
    await user.click(screen.getByRole('button', { name: 'Borrar el borrador Muro de mayo' }))
    expect(api.deleteVersion).toHaveBeenCalledWith('v3')
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
  })

  test('el número de paneles usa el singular cuando hay uno', async () => {
    render(<VersionsPage />)
    expect(await screen.findByText(/· 1 panel$/)).toBeInTheDocument()
    expect(screen.getByText(/· 0 paneles$/)).toBeInTheDocument()
  })

  test('si publicar falla, muestra el motivo', async () => {
    const user = userEvent.setup()
    api.publishVersion.mockRejectedValueOnce(new Error('La versión no tiene paneles'))
    render(<VersionsPage />)
    await action(user, 'Publicar')
    await user.click(screen.getByRole('button', { name: 'Sustituir' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('La versión no tiene paneles')
  })
})

describe('VersionsPage: interruptor de pared activa', () => {
  const ON = '¿Activar «Muro de mayo pasado»?'
  const OFF = '¿Apagar «Muro de noviembre»? No quedará ninguna pared activa. Mientras esté apagada no se podrán crear ni editar bloques, apuntar repeticiones ni corregir presas.'
  const onlyOld = () => api.listVersions.mockResolvedValue([{ ...active, is_active: false }, old])

  test('hay un interruptor por pared publicada, encendido solo en la activa', async () => {
    render(<VersionsPage />)
    expect(await screen.findAllByRole('switch')).toHaveLength(2)
    expect(screen.getByRole('switch', { name: 'Activa: Muro de noviembre' })).toBeChecked()
    expect(screen.getByRole('switch', { name: 'Activa: Muro de mayo pasado' })).not.toBeChecked()
  })

  test.each([
    ['encender', 'Muro de mayo pasado', ON, onlyOld],
    ['apagar', 'Muro de noviembre', OFF, () => {}],
  ])('cancelar al %s no llama a nada', async (_, name, message, setUp) => {
    const user = userEvent.setup()
    setUp()
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    render(<VersionsPage />)
    await user.click(await screen.findByRole('switch', { name: `Activa: ${name}` }))
    expect(confirm).toHaveBeenCalledWith(message)
    expect(api.setVersionActive).not.toHaveBeenCalled()
  })

  test('aceptar al apagar cambia la pared activa y recarga', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<VersionsPage />)
    await user.click(await screen.findByRole('switch', { name: 'Activa: Muro de noviembre' }))
    expect(api.setVersionActive).toHaveBeenCalledWith('v2', false)
    await waitFor(() => expect(api.listVersions).toHaveBeenCalledTimes(2))
  })

  test.each([
    ['Sustituir', ['v1', true]],
    ['Es otra pared', ['v1', true, true]],
  ])('encender con otra activa pregunta: «%s»', async (button, args) => {
    const user = userEvent.setup()
    render(<VersionsPage />)
    await user.click(await screen.findByRole('switch', { name: 'Activa: Muro de mayo pasado' }))
    expect(api.setVersionActive).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: button }))
    expect(api.setVersionActive).toHaveBeenCalledWith(...args)
  })

  test('al apagar la activa desaparece «Corregir presas»', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    api.listVersions.mockResolvedValueOnce([active, old]).mockResolvedValue([{ ...active, is_active: false }, old])
    render(<VersionsPage />)
    await user.click(await screen.findByRole('switch', { name: 'Activa: Muro de noviembre' }))
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Activa: Muro de noviembre' })).not.toBeChecked())
    await openActions(user, 'Muro de noviembre')
    expect(screen.queryByRole('button', { name: 'Corregir presas' })).not.toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Activa: Muro de noviembre' })).not.toBeChecked()
  })

  test('si el cambio falla, muestra el motivo y el interruptor no se mueve', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    onlyOld()
    api.setVersionActive.mockRejectedValueOnce(new Error('No se pudo cambiar la pared activa'))
    render(<VersionsPage />)
    await user.click(await screen.findByRole('switch', { name: 'Activa: Muro de mayo pasado' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo cambiar la pared activa')
    expect(screen.getByRole('switch', { name: 'Activa: Muro de mayo pasado' })).not.toBeChecked()
  })
})

describe('VersionsPage: borrar muro', () => {
  async function openSheet(user: ReturnType<typeof userEvent.setup>) {
    render(<VersionsPage />)
    await action(user, 'Borrar el muro Muro de noviembre', 'Muro de noviembre')
    return screen.findByRole('dialog')
  }

  test('enseña el recuento de lo que se pierde', async () => {
    const dialog = await openSheet(userEvent.setup())
    expect(api.wallDeletionSummary).toHaveBeenCalledWith('v2')
    expect(dialog).toHaveTextContent(
      'Se borrarán para siempre 5 bloques (de ellos, 2 borradores, también de otras personas) y 7 repeticiones.')
    expect(api.deleteWall).not.toHaveBeenCalled()
  })

  test('el recuento usa el singular cuando hay uno', async () => {
    api.wallDeletionSummary.mockResolvedValueOnce({ problems: 1, drafts: 1, ascents: 1 })
    const dialog = await openSheet(userEvent.setup())
    expect(dialog).toHaveTextContent(
      'Se borrarán para siempre 1 bloque (de ellos, 1 borrador, también de otras personas) y 1 repetición.')
  })

  test('avisa y borra al aceptar, sin escribir nada', async () => {
    const user = userEvent.setup()
    const dialog = await openSheet(user)
    expect(dialog).toHaveAccessibleName('¿Borrar «Muro de noviembre»?')
    expect(within(dialog).queryByRole('textbox')).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Aceptar' }))
    expect(api.deleteWall).toHaveBeenCalledWith('v2')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(api.listVersions).toHaveBeenCalledTimes(2)
    expect(screen.queryByText(/Muro borrado/)).not.toBeInTheDocument()
  })

  test('cancelar cierra el aviso sin borrar', async () => {
    const user = userEvent.setup()
    const dialog = await openSheet(user)
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(api.deleteWall).not.toHaveBeenCalled()
  })

  test.each([
    [3, 'Muro borrado, pero 3 fotos no se pudieron eliminar.'],
    [1, 'Muro borrado, pero 1 foto no se pudo eliminar.'],
  ])('avisa si quedan %i fotos sin eliminar', async (photosLeft, message) => {
    const user = userEvent.setup()
    api.deleteWall.mockResolvedValueOnce({ photosLeft })
    const dialog = await openSheet(user)
    await user.click(within(dialog).getByRole('button', { name: 'Aceptar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
  })

  test('si no se puede calcular el recuento, avisa y no abre la hoja', async () => {
    const user = userEvent.setup()
    api.wallDeletionSummary.mockRejectedValueOnce(new Error('No se pudo calcular lo que se borra'))
    render(<VersionsPage />)
    await action(user, 'Borrar el muro Muro de noviembre', 'Muro de noviembre')
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo calcular lo que se borra')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  test('si borrar falla, el motivo se ve dentro de la hoja', async () => {
    const user = userEvent.setup()
    api.deleteWall.mockRejectedValueOnce(new Error('No se pudo borrar el muro'))
    const dialog = await openSheet(user)
    await user.click(within(dialog).getByRole('button', { name: 'Aceptar' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('No se pudo borrar el muro')
    expect(screen.getAllByRole('alert')).toHaveLength(1)
  })
})

describe('VersionsPage: acceso', () => {
  test('el código y el cartel van en su apartado, y se puede cambiar', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<VersionsPage />)
    await user.click(await screen.findByRole('button', { name: 'Acceso' }))
    const acceso = screen.getByRole('region', { name: 'Acceso' })
    expect(acceso).toHaveTextContent('123 456')
    expect(within(acceso).getByRole('link', { name: 'Cartel de Muro de noviembre' })).toHaveAttribute('href', '/admin/paredes/cartel/v2')
    await user.click(within(acceso).getByRole('button', { name: 'Cambiar el código de Muro de noviembre' }))
    expect(sites.rotateWallCode).toHaveBeenCalledWith('v2')
  })
})

test('el último día de la pared es opcional: se pone, se ve en su tarjeta y se quita', async () => {
  const user = userEvent.setup()
  render(<VersionsPage />)
  await action(user, 'Poner último día', 'Muro de noviembre')
  expect(screen.getByRole('button', { name: 'Guardar' })).toBeDisabled()
  await user.type(screen.getByLabelText('Último día'), '2027-01-30')
  api.listVersions.mockResolvedValue([{ ...active, ends_on: '2027-01-30' }])
  await user.click(screen.getByRole('button', { name: 'Guardar' }))
  expect(api.setWallEnd).toHaveBeenCalledWith('v2', '2027-01-30')
  expect(await screen.findByText(/hasta el 30 ene/)).toBeInTheDocument()
  await action(user, 'Cambiar el último día', 'Muro de noviembre')
  await user.click(screen.getByRole('button', { name: 'Quitar la fecha' }))
  expect(api.setWallEnd).toHaveBeenLastCalledWith('v2', null)
})

describe('Personas del rocódromo', () => {
  test('con todas las paredes privadas apagadas se sigue viendo quién entró, sin apartado de códigos', async () => {
    const user = userEvent.setup()
    api.listVersions.mockResolvedValue([old])
    render(<VersionsPage />)
    await user.click(await screen.findByRole('button', { name: 'Personas' }))
    expect(await screen.findByRole('button', { name: 'Quitar a Nerea' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Acceso' })).not.toBeInTheDocument()
  })

  test('enseña quién ha entrado y quita a alguien tras confirmar', async () => {
    const user = userEvent.setup()
    render(<VersionsPage />)
    await user.click(await screen.findByRole('button', { name: 'Personas' }))
    const list = await screen.findByRole('list', { name: 'Personas' })
    expect(within(list).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      expect.stringContaining('NereaMuro de noviembre · desde el 12 ene'),
      expect.stringContaining('AsierSolo paredes antiguas · desde el 13 ene'),
    ])
    siteAdmin.listSitePeople.mockResolvedValue([])
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    await user.click(screen.getByRole('button', { name: 'Quitar a Nerea' }))
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('¿Quitar a Nerea? Dejará de ver tus paredes.'))
    expect(siteAdmin.removeFromSite).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Quitar a Nerea' }))
    expect(siteAdmin.removeFromSite).toHaveBeenCalledWith('s1', 'u1')
    expect(await screen.findByText(/Aún no ha entrado nadie/)).toBeInTheDocument()
  })

  test('quien solo lleva su rocódromo vuelve al Perfil, y no ve avisos de fotos sin borrar', async () => {
    me.profile = { id: 'yo', is_owner: false, is_admin: false }
    api.deleteWall.mockResolvedValue({ photosLeft: 2 })
    const user = userEvent.setup()
    render(<VersionsPage />)
    expect(await screen.findByRole('link', { name: 'Perfil' })).toHaveAttribute('href', '/perfil')
    await openActions(user, 'Muro de noviembre')
    await user.click(screen.getByRole('button', { name: 'Borrar el muro Muro de noviembre' }))
    await user.click(await screen.findByRole('button', { name: 'Aceptar' }))
    await waitFor(() => expect(api.deleteWall).toHaveBeenCalled())
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('Un sitio que alguien ha pedido', () => {
  const site = (status: string) => sites.listSites.mockResolvedValueOnce([{ id: 's1', name: 'Roco nuevo', kind: 'rocodromo', is_private: true, lat: null, lng: null, status, group_id: null }])
  test('en revisión, se decide desde la solicitud, no con «Aprobar»', async () => {
    site('pendiente')
    requestOfSite.mockResolvedValue({ id: 'r1', state: 'pendiente' })
    render(<VersionsPage />)
    expect(await screen.findByRole('link', { name: 'Revisar la solicitud' })).toHaveAttribute('href', '/admin/solicitudes/r1')
    expect(screen.queryByRole('button', { name: 'Aprobar' })).toBeNull()
  })
  test('aprobado y sin paredes, ofrece montarla con las fotos que mandaron', async () => {
    site('aprobado')
    api.listVersions.mockResolvedValue([])
    requestOfSite.mockResolvedValue({ id: 'r1', state: 'aprobado' })
    render(<VersionsPage />)
    expect(await screen.findByRole('link', { name: 'Montarla con las fotos de la solicitud' })).toHaveAttribute('href', '/admin/solicitudes/r1')
  })
  test('lo sigue ofreciendo si se dejó a medias y la pared está sin fotos', async () => {
    site('aprobado')
    api.listVersions.mockResolvedValue([{ id: 'v9', name: 'A medias', site_id: 's1', is_private: true, is_active: false, published_at: null, ends_on: null, created_at: '2026-12-23T10:00:00Z', panels: [] }] as never)
    requestOfSite.mockResolvedValue({ id: 'r1', state: 'aprobado' })
    render(<VersionsPage />)
    expect(await screen.findByText('A medias')).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: 'Montarla con las fotos de la solicitud' })).toBeInTheDocument()
  })
})

describe('Quién lo lleva', () => {
  const share = vi.fn(async (_d: { url: string }) => {})
  beforeEach(() => { Object.defineProperty(navigator, 'share', { value: share, configurable: true }) })
  afterEach(() => { Reflect.deleteProperty(navigator, 'share') })

  const since = '2026-12-24T10:00:00Z'
  const row = (name: RegExp) => screen.findByRole('button', { name })
  const sheet = () => screen.getByRole('dialog', { name: 'Quién lo lleva' })
  const invite = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(await row(/Quién lo lleva/))
    await user.click(within(sheet()).getByRole('button', { name: 'Invitar a alguien sin cuenta' }))
    return screen.getByRole('dialog', { name: 'Invitar a alguien sin cuenta' })
  }

  test('sin nadie apuntado lo llevas tú; sumar a otra persona te apunta también', async () => {
    const user = userEvent.setup()
    render(<VersionsPage />)
    await user.click(await row(/Quién lo lleva.*Tú/))
    await user.type(within(sheet()).getByRole('searchbox'), 'iker')
    await user.click(within(sheet()).getByRole('button', { name: /Iker/ }))
    await user.click(within(sheet()).getByRole('button', { name: 'Guardar' }))
    expect(siteAdmin.changeSiteAdmins).toHaveBeenCalledWith('s1', { added: ['yo', 'i'], removed: [], withPlan: [] })
  })

  test('pasárselo a otra persona: se guarda de una vez y se dice quién lo lleva ahora', async () => {
    siteAdmin.listAdminsOf.mockResolvedValueOnce([{ id: 'i', since }]).mockResolvedValueOnce([{ id: 'j', since }])
    requestOfSite.mockResolvedValue({ id: 'r1', userId: 'n', state: 'aprobado' })
    const user = userEvent.setup()
    render(<VersionsPage />)
    await user.click(await row(/Quién lo lleva.*Iker/))
    expect(sheet()).toHaveTextContent('Administrador de sitio · desde el 24 dic')
    expect(await within(sheet()).findByText('Lo pidió · Básica')).toBeInTheDocument()
    await user.click(within(sheet()).getByRole('button', { name: /Iker/ }))
    await user.type(within(sheet()).getByRole('searchbox'), 'jon')
    await user.click(within(sheet()).getByRole('button', { name: /Jon/ }))
    await user.click(within(sheet()).getByRole('button', { name: 'Guardar' }))
    expect(siteAdmin.changeSiteAdmins).toHaveBeenCalledWith('s1', { added: ['j'], removed: ['i'], withPlan: ['j'] })
    expect(await row(/Quién lo lleva.*Jon/)).toBeInTheDocument()
    expect(document.querySelector('.toast')).toHaveTextContent('Ahora lo lleva Jon')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  test('a quien le falta la suscripción, se avisa', async () => {
    siteAdmin.listAdminsOf.mockResolvedValueOnce([{ id: 'i', since }, { id: 'j', since }])
    render(<VersionsPage />)
    expect(await row(/Quién lo lleva.*Iker y Jon/)).toBeInTheDocument()
    expect(screen.getByText('Jon todavía no puede gestionarlo: le falta la suscripción de Administrador de sitio.')).toBeInTheDocument()
  })

  test('si no se puede guardar, lo dice y no se pierde lo marcado', async () => {
    siteAdmin.listAdminsOf.mockResolvedValueOnce([{ id: 'i', since }])
    siteAdmin.changeSiteAdmins.mockRejectedValueOnce(new Error('Esa persona ya no tiene cuenta'))
    const user = userEvent.setup()
    render(<VersionsPage />)
    await user.click(await row(/Quién lo lleva/))
    await user.click(within(sheet()).getByRole('button', { name: /Administrador principal/ }))
    await user.click(within(sheet()).getByRole('button', { name: 'Guardar' }))
    expect(await within(sheet()).findByRole('alert')).toHaveTextContent('Esa persona ya no tiene cuenta')
    expect(within(sheet()).getByRole('button', { name: /Administrador principal/ })).toHaveAttribute('aria-pressed', 'true')
  })

  test('invitar a quien no tiene cuenta: se suma a quien ya lo lleva, con la suscripción o sin ella', async () => {
    const user = userEvent.setup()
    render(<VersionsPage />)
    const invitar = await invite(user)
    expect(invitar).toHaveTextContent('Quien ya lo lleva sigue igual.')
    const plan = within(invitar).getByRole('switch', { name: 'Activar su suscripción' })
    expect(plan).toHaveAttribute('aria-checked', 'true')
    await user.click(plan)
    await user.click(within(invitar).getByRole('button', { name: 'Compartir enlace' }))
    expect(createInviteLink).toHaveBeenCalledWith('s1', false)
    expect(share).toHaveBeenCalledWith(expect.objectContaining({ url: 'https://app.test/llevar-rocodromo#abc' }))
    // Volver a tocar comparte el mismo: no crea otro
    await user.click(within(invitar).getByRole('button', { name: 'Compartir enlace' }))
    expect(createInviteLink).toHaveBeenCalledTimes(1)
    expect(share).toHaveBeenCalledTimes(2)
  })

  test('sin menú de compartir, lo copia', async () => {
    Reflect.deleteProperty(navigator, 'share')
    const user = userEvent.setup()
    render(<VersionsPage />)
    await user.click(within(await invite(user)).getByRole('button', { name: 'Compartir enlace' }))
    expect(await screen.findByText('Enlace copiado')).toBeInTheDocument()
    expect(await navigator.clipboard.readText()).toBe('https://app.test/llevar-rocodromo#abc')
  })

  test('quien lleva el rocódromo no lo ve: nombrar a alguien es cosa del principal', async () => {
    me.profile = { id: 'yo', is_owner: false, is_admin: false }
    render(<VersionsPage />)
    await screen.findByRole('heading', { level: 1 })
    await waitFor(() => expect(api.listVersions).toHaveBeenCalled())
    expect(screen.queryByText('Quién lo lleva')).toBeNull()
    me.profile = { id: 'yo', is_owner: true, is_admin: true }
  })
})

describe('la guía de quien lleva un rocódromo', () => {
  const open = () => screen.findByRole('dialog', { name: 'Monta tus paredes' }, { timeout: 3000 })
  beforeEach(() => { me.profile = { id: 'yo', is_owner: false, is_admin: false, guides_seen: [] } as typeof me.profile })
  afterEach(() => { me.profile = { id: 'yo', is_owner: true, is_admin: true } })

  test('sin paredes solo explica cómo montarlas', async () => {
    api.listVersions.mockResolvedValue([])
    render(<VersionsPage />)
    expect(await open()).toHaveTextContent('1 de 1')
  })

  test('con una pared privada, también el código y las personas', async () => {
    api.listVersions.mockResolvedValue([{ id: 'v2', site_id: 's1', name: 'Muro de noviembre', created_at: '', published_at: '2026-11-01', is_active: true, is_private: true, ends_on: null, panels: [panel('a', 1)] }])
    render(<VersionsPage />)
    expect(await open()).toHaveTextContent('1 de 3')
  })
})
