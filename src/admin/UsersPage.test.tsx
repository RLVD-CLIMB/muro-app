import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { menuValue } from '../test/menu.ts'

const api = vi.hoisted(() => ({
  listMembers: vi.fn(),
  deleteUser: vi.fn(async (_id: string, _heir: string | null) => {}),
  createGenericUser: vi.fn(async (_name: string) => {}),
  setAdmin: vi.fn(async (_id: string, _v: boolean) => {}),
  resetPassword: vi.fn(async (_id: string, _pw: string) => {}),
  setTrainingRoles: vi.fn(async (_id: string, _coach: boolean, _self: boolean) => {}),
}))
vi.mock('../data/members.ts', () => api)
const subs = vi.hoisted(() => ({
  listSubscriptions: vi.fn(async () => new Map([['z', ['basica']]])),
  setSubscription: vi.fn(async (_id: string, _plans: string[]) => {}),
  listCharged: vi.fn(async () => new Set<string>()),
  setCharge: vi.fn(async (_id: string, _v: boolean) => {}),
  paidAccounts: vi.fn(async () => false),
  listPlanRequests: vi.fn(async () => [] as { userId: string; plan: string; since: string }[]),
  dropPlanRequests: vi.fn(async (_id: string) => {}),
}))
vi.mock('../data/subscriptions.ts', () => subs)
const auth = vi.hoisted(() => ({ profile: { id: 'a', is_owner: true } }))
vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => auth }))

const listSiteAdmins = vi.hoisted(() => vi.fn(async () => [] as { siteId: string; userId: string }[]))
vi.mock('../data/siteAdmin.ts', () => ({ listSiteAdmins }))

const { UsersPage } = await import('./UsersPage.tsx')

const member = (id: string, name: string, over: object = {}) =>
  ({ id, name, isAdmin: false, isGeneric: false, isOwner: false, joinedAt: '2026-02-01T10:00:00Z', problems: 0, firstName: null, lastName: null, nickname: null, isCoach: false, isSelfCoached: false, ...over })
const members = [
  member('a', 'Ana', { isAdmin: true, isOwner: true, problems: 3 }),
  member('g', 'Antiguos', { isGeneric: true }),
  member('z', 'Zoe', { problems: 1 }),
]
const renderPage = () => render(<MemoryRouter><UsersPage /></MemoryRouter>)
/** Pulsa «Acciones» de una persona y devuelve su hoja */
async function acciones(user: ReturnType<typeof userEvent.setup>, who: string) {
  await user.click(await screen.findByRole('button', { name: `Acciones de ${who}` }))
  return screen.getByRole('dialog', { name: who })
}
async function opciones(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Opciones' }))
  return screen.getByRole('dialog')
}
const row = async (name: string) =>
  within(await screen.findByRole('list', { name: 'Usuarios' })).getAllByRole('listitem')
    .find((li) => li.querySelector('strong')!.textContent === name)!

beforeEach(() => {
  vi.clearAllMocks()
  auth.profile = { id: 'a', is_owner: true }
  subs.paidAccounts.mockResolvedValue(false)
  api.listMembers.mockResolvedValue(members)
})
afterEach(() => vi.restoreAllMocks())

test('lista con su tipo; al principal no se le toca y un genérico no puede ser administrador', async () => {
  renderPage()
  const user = userEvent.setup()
  expect(await row('Ana')).toHaveTextContent('Administrador principal')
  expect(await row('Antiguos')).toHaveTextContent('Genérico')
  expect(await row('Zoe')).toHaveTextContent('1 bloque')
  // La fecha, en números
  expect(await row('Zoe')).toHaveTextContent('01/02/26')
  const ana = await acciones(user, 'Ana')
  expect(within(ana).queryByRole('button', { name: /Eliminar|administrador|Restablecer/ })).not.toBeInTheDocument()
  await user.click(within(ana).getByRole('button', { name: 'Listo' }))
  const generico = await acciones(user, 'Antiguos')
  expect(within(generico).queryByRole('button', { name: /administrador/ })).not.toBeInTheDocument()
  expect(within(generico).getByRole('button', { name: 'Eliminar a Antiguos' })).toBeInTheDocument()
})

test('el principal da y quita el permiso, confirmando', async () => {
  const user = userEvent.setup()
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true)
  renderPage()
  await user.click(within(await acciones(user, 'Zoe')).getByRole('button', { name: 'Hacer administrador a Zoe' }))
  expect(api.setAdmin).not.toHaveBeenCalled()
  api.listMembers.mockResolvedValue([members[0], member('z', 'Zoe', { isAdmin: true })])
  await user.click(within(await acciones(user, 'Zoe')).getByRole('button', { name: 'Hacer administrador a Zoe' }))
  expect(confirm).toHaveBeenLastCalledWith('¿Hacer administrador a «Zoe»? Podrá gestionar paredes y usuarios, y borrar cualquier bloque.')
  expect(api.setAdmin).toHaveBeenCalledWith('z', true)
  await user.click(within(await acciones(user, 'Zoe')).getByRole('button', { name: 'Quitar administrador a Zoe' }))
  expect(api.setAdmin).toHaveBeenLastCalledWith('z', false)
})

test('un administrador que no es el principal no ve los botones de permisos', async () => {
  auth.profile = { id: 'otro', is_owner: false }
  const user = userEvent.setup()
  renderPage()
  const zoe = await acciones(user, 'Zoe')
  expect(within(zoe).queryByRole('button', { name: /administrador a/ })).not.toBeInTheDocument()
  expect(within(zoe).getByRole('button', { name: 'Eliminar a Zoe' })).toBeInTheDocument()
  // Y en masa tampoco: solo se puede eliminar
  await user.click(within(zoe).getByRole('button', { name: 'Listo' }))
  await user.click(screen.getByRole('button', { name: 'Seleccionar a Zoe' }))
  const sheet = await opciones(user)
  expect(within(sheet).queryByRole('button', { name: /administrador/ })).not.toBeInTheDocument()
  expect(within(sheet).getByRole('button', { name: 'Eliminar a Zoe' })).toBeInTheDocument()
})

test('busca por nombre, nombre y apellido y apodo, sin importar mayúsculas ni acentos', async () => {
  const user = userEvent.setup()
  api.listMembers.mockResolvedValue([
    member('z', 'Zoe', { firstName: 'Zoe', lastName: 'Pérez' }),
    member('j', 'Nube', { firstName: 'José', lastName: 'Gil', nickname: 'Nube' }),
  ])
  renderPage()
  const search = await screen.findByRole('searchbox', { name: 'Buscar usuarios' })
  const count = () => within(screen.getByRole('list', { name: 'Usuarios' })).getAllByRole('listitem').length
  for (const [text, found] of [['jose', 1], ['jose gil', 1], ['PEREZ', 1], ['nube', 1]] as const) {
    await user.clear(search)
    await user.type(search, text)
    expect(count(), text).toBe(found)
  }
  await user.clear(search)
  await user.type(search, 'nadie')
  expect(screen.getByText('Nadie con esos filtros')).toBeInTheDocument()
})

test('el rango de fechas de alta se pone aparte, debajo del buscador, y se puede quitar', async () => {
  const user = userEvent.setup()
  api.listMembers.mockResolvedValue([
    member('z', 'Zoe', { joinedAt: '2026-03-15T10:00:00Z' }),
    member('j', 'José', { joinedAt: '2026-05-28T10:00:00Z' }),
    member('k', 'Kai', { joinedAt: '2026-07-02T10:00:00Z' }),
  ])
  renderPage()
  const names = async () => within(await screen.findByRole('list', { name: 'Usuarios' })).getAllByRole('listitem').map((li) => li.querySelector('strong')!.textContent)
  expect(await names()).toEqual(['Zoe', 'José', 'Kai'])
  await user.click(screen.getByRole('button', { name: 'Filtrar' }))
  const dates = screen.getByRole('group', { name: 'Fecha de alta' })
  await user.type(within(dates).getByLabelText('Alta desde'), '2026-05-01')
  expect(await names()).toEqual(['José', 'Kai'])
  await user.type(within(dates).getByLabelText('Alta hasta'), '2026-06-30')
  expect(await names()).toEqual(['José'])
  // Se combina con el texto
  await user.type(screen.getByRole('searchbox', { name: 'Buscar usuarios' }), 'kai')
  expect(screen.getByText('Nadie con esos filtros')).toBeInTheDocument()
  await user.click(within(dates).getByRole('button', { name: 'Quitar fechas' }))
  expect(await names()).toEqual(['Kai'])
})

test('restablece la contraseña con una provisional que escribe el admin', async () => {
  const user = userEvent.setup()
  renderPage()
  await user.click(within(await acciones(user, 'Zoe')).getByRole('button', { name: 'Restablecer contraseña de Zoe' }))
  const dialog = screen.getByRole('dialog', { name: 'Contraseña provisional para «Zoe»' })
  const field = within(dialog).getByLabelText('Contraseña provisional')
  await user.type(field, 'corta')
  await user.click(within(dialog).getByRole('button', { name: 'Aceptar' }))
  expect(within(dialog).getByRole('alert')).toHaveTextContent('8 caracteres como mínimo')
  expect(api.resetPassword).not.toHaveBeenCalled()
  await user.clear(field)
  await user.type(field, 'Provisional1!')
  await user.click(within(dialog).getByRole('button', { name: 'Aceptar' }))
  expect(api.resetPassword).toHaveBeenCalledWith('z', 'Provisional1!')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(screen.getByRole('status')).toHaveTextContent('Zoe')
})

test('un admin que no es el principal no restablece contraseñas', async () => {
  const user = userEvent.setup()
  auth.profile = { id: 'a', is_owner: false }
  renderPage()
  expect(within(await acciones(user, 'Zoe')).queryByRole('button', { name: /Restablecer/ })).not.toBeInTheDocument()
})

test('no se restablece la del principal ni la de un genérico; cada persona tiene su progreso', async () => {
  const user = userEvent.setup()
  renderPage()
  const zoe = await acciones(user, 'Zoe')
  expect(within(zoe).getByRole('button', { name: 'Ver progreso de Zoe' })).toBeInTheDocument()
  await user.click(within(zoe).getByRole('button', { name: 'Listo' }))
  expect(within(await acciones(user, 'Ana')).queryByRole('button', { name: /Restablecer/ })).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Listo' }))
  const generico = await acciones(user, 'Antiguos')
  expect(within(generico).queryByRole('button', { name: /Restablecer/ })).not.toBeInTheDocument()
  expect(within(generico).queryByRole('button', { name: /progreso/ })).not.toBeInTheDocument()
})

test('crea un usuario genérico', async () => {
  const user = userEvent.setup()
  renderPage()
  await user.type(await screen.findByLabelText('Usuario genérico nuevo'), 'Invitados')
  await user.click(screen.getByRole('button', { name: 'Crear' }))
  expect(api.createGenericUser).toHaveBeenCalledWith('Invitados')
  expect(screen.getByLabelText('Usuario genérico nuevo')).toHaveValue('')
})

test('al eliminar a quien tiene bloques se elige el genérico que se los queda', async () => {
  const user = userEvent.setup()
  renderPage()
  await user.click(within(await acciones(user, 'Zoe')).getByRole('button', { name: 'Eliminar a Zoe' }))
  const dialog = screen.getByRole('dialog', { name: '¿Eliminar a «Zoe»?' })
  expect(menuValue('Sus bloques pasan a', dialog)).toBe('Antiguos')
  await user.click(within(dialog).getByRole('button', { name: 'Aceptar' }))
  expect(api.deleteUser).toHaveBeenCalledWith('z', 'g')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('sin genéricos avisa y no deja aceptar; sin bloques no hace falta', async () => {
  const user = userEvent.setup()
  api.listMembers.mockResolvedValue([members[0], members[2], member('y', 'Yago')])
  renderPage()
  await user.click(within(await acciones(user, 'Zoe')).getByRole('button', { name: 'Eliminar a Zoe' }))
  expect(screen.getByRole('dialog')).toHaveTextContent('Crea antes un usuario genérico')
  expect(screen.getByRole('button', { name: 'Aceptar' })).toBeDisabled()
  await user.click(screen.getByRole('button', { name: 'Cancelar' }))
  await user.click(within(await acciones(user, 'Yago')).getByRole('button', { name: 'Eliminar a Yago' }))
  await user.click(screen.getByRole('button', { name: 'Aceptar' }))
  expect(api.deleteUser).toHaveBeenCalledWith('y', null)
})

test('si falla, lo dice y no cierra', async () => {
  const user = userEvent.setup()
  api.deleteUser.mockRejectedValueOnce(new Error('No se pudo eliminar el usuario'))
  renderPage()
  await user.click(within(await acciones(user, 'Zoe')).getByRole('button', { name: 'Eliminar a Zoe' }))
  await user.click(screen.getByRole('button', { name: 'Aceptar' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo eliminar el usuario')
  expect(screen.getByRole('dialog')).toBeInTheDocument()
})

test('en masa: se seleccionan varios y se eliminan de golpe, con un solo genérico para los bloques', async () => {
  const user = userEvent.setup()
  api.listMembers.mockResolvedValue([members[0], members[1], members[2], member('y', 'Yago'), member('w', 'Wen', { problems: 2 })])
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Seleccionar a Zoe' }))
  await user.click(screen.getByRole('button', { name: 'Seleccionar a Yago' }))
  await user.click(screen.getByRole('button', { name: 'Seleccionar a Ana' }))
  expect(screen.getByRole('toolbar', { name: 'Acciones en masa' })).toHaveTextContent('3 seleccionados')
  // Ana es administradora: no se elimina
  await user.click(within(await opciones(user)).getByRole('button', { name: 'Eliminar a 3 usuarios' }))
  const dialog = screen.getByRole('dialog', { name: '¿Eliminar a 2 usuarios?' })
  expect(dialog).toHaveTextContent('Zoe, Yago')
  expect(menuValue('Sus bloques pasan a', dialog)).toBe('Antiguos')
  await user.click(within(dialog).getByRole('button', { name: 'Aceptar' }))
  expect(api.deleteUser.mock.calls).toEqual([['z', 'g'], ['y', null]])
  expect(screen.queryByRole('toolbar', { name: 'Acciones en masa' })).not.toBeInTheDocument()
})

test('en masa: el principal hace o quita administradores de varios a la vez, confirmando', async () => {
  const user = userEvent.setup()
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true)
  api.listMembers.mockResolvedValue([members[0], member('z', 'Zoe'), member('y', 'Yago'), member('m', 'Mia', { isAdmin: true })])
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Seleccionar a Zoe' }))
  await user.click(screen.getByRole('button', { name: 'Seleccionar a Yago' }))
  await user.click(screen.getByRole('button', { name: 'Seleccionar a Mia' }))
  const sheet = await opciones(user)
  await user.click(within(sheet).getByRole('button', { name: 'Hacer administrador a 3 usuarios' }))
  expect(api.setAdmin).not.toHaveBeenCalled()
  await user.click(within(sheet).getByRole('button', { name: 'Hacer administrador a 3 usuarios' }))
  expect(confirm).toHaveBeenLastCalledWith('¿Hacer administrador a 2 usuarios? Podrá gestionar paredes y usuarios, y borrar cualquier bloque.')
  expect(api.setAdmin.mock.calls).toEqual([['z', true], ['y', true]])
})

test('«Deseleccionar» quita la selección y la barra', async () => {
  const user = userEvent.setup()
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Seleccionar a Zoe' }))
  await user.click(screen.getByRole('button', { name: 'Deseleccionar' }))
  expect(screen.queryByRole('toolbar')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Seleccionar a Zoe' })).toHaveAttribute('aria-pressed', 'false')
})

test('lo seleccionado que la búsqueda deja oculto no se toca en masa', async () => {
  const user = userEvent.setup()
  api.listMembers.mockResolvedValue([members[0], member('z', 'Zoe'), member('y', 'Yago')])
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Seleccionar a Zoe' }))
  await user.type(screen.getByRole('searchbox', { name: 'Buscar usuarios' }), 'yago')
  // Zoe sigue marcada pero no se ve: no cuenta, y no hay barra de acciones
  expect(screen.queryByRole('toolbar')).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Seleccionar a Yago' }))
  await user.click(within(await opciones(user)).getByRole('button', { name: 'Eliminar a Yago' }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Aceptar' }))
  expect(api.deleteUser.mock.calls).toEqual([['y', null]])
})

test('si falla uno al eliminar varios, se ve lo que sí se hizo y el error', async () => {
  const user = userEvent.setup()
  api.listMembers.mockResolvedValue([members[0], member('y', 'Yago'), member('w', 'Wen')])
  api.deleteUser.mockResolvedValueOnce().mockRejectedValueOnce(new Error('No se pudo eliminar el usuario'))
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Seleccionar a Wen' }))
  await user.click(screen.getByRole('button', { name: 'Seleccionar a Yago' }))
  api.listMembers.mockClear()
  await user.click(within(await opciones(user)).getByRole('button', { name: 'Eliminar a 2 usuarios' }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Aceptar' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo eliminar el usuario')
  expect(api.deleteUser).toHaveBeenCalledTimes(2)
  expect(api.listMembers).toHaveBeenCalled()
})

test('la hoja lleva las suscripciones; las de entrenamiento dan también el rol', async () => {
  const user = userEvent.setup()
  renderPage()
  const sheet = await acciones(user, 'Zoe')
  expect(within(sheet).getByRole('switch', { name: 'Básica: Zoe' })).toBeChecked()
  await user.click(within(sheet).getByRole('switch', { name: 'Entrenador: Zoe' }))
  expect(subs.setSubscription).toHaveBeenCalledWith('z', ['basica', 'entrenador'])
  expect(api.setTrainingRoles).toHaveBeenCalledWith('z', true, false)
})

test('con las cuentas de pago apagadas no se habla de cobrar', async () => {
  const user = userEvent.setup()
  renderPage()
  expect(await row('Zoe')).not.toHaveTextContent('gratis')
  expect(screen.queryByText(/cobra/i)).toBeNull()
  const sheet = await acciones(user, 'Zoe')
  expect(within(sheet).queryByRole('switch', { name: /Cobrar/ })).toBeNull()
  expect(within(sheet).getByRole('switch', { name: 'Básica: Zoe' })).toBeInTheDocument()
  expect(subs.listPlanRequests).not.toHaveBeenCalled()
})

test('lo que ha pedido se ve en su hoja, y se puede quitar sin activarlo', async () => {
  subs.paidAccounts.mockResolvedValue(true)
  subs.listPlanRequests.mockResolvedValueOnce([{ userId: 'z', plan: 'entrenador', since: '2026-12-24T10:00:00Z' }])
  const user = userEvent.setup()
  renderPage()
  const sheet = await acciones(user, 'Zoe')
  expect(await within(sheet).findByText('Lo ha pedido el 24 dic')).toBeInTheDocument()
  await user.click(within(sheet).getByRole('button', { name: 'Quitar lo que ha pedido' }))
  expect(subs.dropPlanRequests).toHaveBeenCalledWith('z')
  await waitFor(() => expect(within(sheet).queryByText(/Lo ha pedido/)).toBeNull())
  expect(within(sheet).queryByRole('button', { name: 'Quitar lo que ha pedido' })).toBeNull()
})

test('«Cobrar» está apagado y el principal lo enciende', async () => {
  subs.paidAccounts.mockResolvedValue(true)
  const user = userEvent.setup()
  renderPage()
  expect(await row('Zoe')).toHaveTextContent('Básica gratis')
  expect(screen.getByText('Ahora mismo no se cobra a nadie.')).toBeInTheDocument()
  const cobrar = within(await acciones(user, 'Zoe')).getByRole('switch', { name: 'Cobrar: Zoe' })
  expect(cobrar).not.toBeChecked()
  await user.click(cobrar)
  expect(subs.setCharge).toHaveBeenCalledWith('z', true)
})

test('las opciones de varios aplican la suscripción a todos', async () => {
  const user = userEvent.setup()
  api.listMembers.mockResolvedValue([members[0], member('z', 'Zoe'), member('y', 'Yago')])
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Seleccionar a Zoe' }))
  await user.click(screen.getByRole('button', { name: 'Seleccionar a Yago' }))
  const sheet = await opciones(user)
  expect(sheet).toHaveAccessibleName('2 personas')
  await user.click(within(sheet).getByRole('switch', { name: 'Básica: 2 usuarios' }))
  // Zoe ya la tenía y Yago no: se enciende para los dos
  expect(subs.setSubscription.mock.calls).toEqual([['z', ['basica']], ['y', ['basica']]])
})

test('un admin que no es el principal solo cambia los de entrenamiento, y un genérico no tiene ninguno', async () => {
  auth.profile = { id: 'x', is_owner: false }
  renderPage()
  const user = userEvent.setup()
  expect(await row('Antiguos')).not.toHaveTextContent('Cuenta gratuita')
  const zoe = await acciones(user, 'Zoe')
  expect(within(zoe).getAllByRole('switch').map((b) => b.getAttribute('aria-label'))).toEqual(['Entrenamiento: Zoe', 'Entrenador: Zoe'])
  await user.click(within(zoe).getByRole('button', { name: 'Listo' }))
  expect(within(await acciones(user, 'Antiguos')).queryByRole('switch')).not.toBeInTheDocument()
})

test('desde «Por hacer» se abre directamente su hoja, y dice que su rocódromo está aprobado', async () => {
  listSiteAdmins.mockResolvedValueOnce([{ siteId: 's1', userId: 'z' }])
  render(<MemoryRouter initialEntries={['/admin/usuarios?usuario=z']}><UsersPage /></MemoryRouter>)
  const sheet = await screen.findByRole('dialog', { name: 'Zoe' })
  await within(sheet).findByText(/Básica · Rocódromo aprobado/)
  expect(within(sheet).getByRole('switch', { name: 'Administrador de sitio: Zoe' })).toHaveAttribute('aria-checked', 'false')
})
