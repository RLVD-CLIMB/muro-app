import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'

const api = vi.hoisted(() => ({
  listMembers: vi.fn(),
  deleteUser: vi.fn(async (_id: string, _heir: string | null) => {}),
  createGenericUser: vi.fn(async (_name: string) => {}),
  setAdmin: vi.fn(async (_id: string, _v: boolean) => {}),
  resetPassword: vi.fn(async (_id: string, _pw: string) => {}),
}))
vi.mock('../data/members.ts', () => api)
const auth = vi.hoisted(() => ({ profile: { id: 'a', is_owner: true } }))
vi.mock('../auth/AuthProvider.tsx', () => ({ useAuth: () => auth }))

const { UsersPage } = await import('./UsersPage.tsx')

const member = (id: string, name: string, over: object = {}) =>
  ({ id, name, isAdmin: false, isGeneric: false, isOwner: false, joinedAt: '2026-02-01T10:00:00Z', problems: 0, ...over })
const members = [
  member('a', 'Ana', { isAdmin: true, isOwner: true, problems: 3 }),
  member('g', 'Antiguos', { isGeneric: true }),
  member('z', 'Zoe', { problems: 1 }),
]
const renderPage = () => render(<MemoryRouter><UsersPage /></MemoryRouter>)
const row = async (name: string) =>
  within(await screen.findByRole('list', { name: 'Usuarios' })).getAllByRole('listitem')
    .find((li) => li.querySelector('strong')!.textContent === name)!

beforeEach(() => {
  vi.clearAllMocks()
  auth.profile = { id: 'a', is_owner: true }
  api.listMembers.mockResolvedValue(members)
})
afterEach(() => vi.restoreAllMocks())

test('lista con su tipo; al principal no se le toca y un genérico no puede ser administrador', async () => {
  renderPage()
  expect(await row('Ana')).toHaveTextContent('Administrador principal')
  expect(within(await row('Ana')).queryByRole('button')).not.toBeInTheDocument()
  expect(await row('Antiguos')).toHaveTextContent('Genérico')
  expect(within(await row('Antiguos')).queryByRole('button', { name: /administrador/ })).not.toBeInTheDocument()
  expect(await row('Zoe')).toHaveTextContent('1 bloque')
})

test('el principal da y quita el permiso, confirmando', async () => {
  const user = userEvent.setup()
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true)
  renderPage()
  const give = await screen.findByRole('button', { name: 'Hacer administrador a Zoe' })
  await user.click(give)
  expect(api.setAdmin).not.toHaveBeenCalled()
  api.listMembers.mockResolvedValue([members[0], member('z', 'Zoe', { isAdmin: true })])
  await user.click(give)
  expect(confirm).toHaveBeenLastCalledWith('¿Hacer administrador a «Zoe»? Podrá gestionar paredes y usuarios, y borrar cualquier bloque.')
  expect(api.setAdmin).toHaveBeenCalledWith('z', true)
  await user.click(await screen.findByRole('button', { name: 'Quitar administrador a Zoe' }))
  expect(api.setAdmin).toHaveBeenLastCalledWith('z', false)
})

test('un administrador que no es el principal no ve los botones de permisos', async () => {
  auth.profile = { id: 'otro', is_owner: false }
  renderPage()
  await row('Zoe')
  expect(screen.queryByRole('button', { name: /administrador a/ })).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Eliminar a Zoe' })).toBeInTheDocument()
})

test('busca por nombre sin importar mayúsculas ni acentos', async () => {
  const user = userEvent.setup()
  api.listMembers.mockResolvedValue([member('z', 'Zoe'), member('j', 'José')])
  renderPage()
  const search = await screen.findByRole('searchbox', { name: 'Buscar por nombre' })
  await user.type(search, 'jose')
  expect(within(screen.getByRole('list', { name: 'Usuarios' })).getAllByRole('listitem')).toHaveLength(1)
  await user.clear(search)
  await user.type(search, 'nadie')
  expect(screen.getByText('Nadie con ese nombre')).toBeInTheDocument()
})

test('restablece la contraseña con una provisional que escribe el admin', async () => {
  const user = userEvent.setup()
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Restablecer contraseña de Zoe' }))
  const dialog = screen.getByRole('dialog', { name: 'Contraseña provisional para «Zoe»' })
  const field = within(dialog).getByLabelText('Contraseña provisional')
  await user.type(field, 'corta')
  await user.click(within(dialog).getByRole('button', { name: 'Aceptar' }))
  expect(within(dialog).getByRole('alert')).toHaveTextContent('al menos 8')
  expect(api.resetPassword).not.toHaveBeenCalled()
  await user.clear(field)
  await user.type(field, 'provisional1')
  await user.click(within(dialog).getByRole('button', { name: 'Aceptar' }))
  expect(api.resetPassword).toHaveBeenCalledWith('z', 'provisional1')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(screen.getByRole('status')).toHaveTextContent('Zoe')
})

test('no se restablece la del principal ni la de un genérico; cada persona tiene su progreso', async () => {
  renderPage()
  await row('Zoe')
  expect(screen.queryByRole('button', { name: 'Restablecer contraseña de Ana' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Restablecer contraseña de Antiguos' })).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Ver progreso de Zoe' })).toHaveAttribute('href', '/admin/usuarios/z?nombre=Zoe')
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
  await user.click(await screen.findByRole('button', { name: 'Eliminar a Zoe' }))
  const dialog = screen.getByRole('dialog', { name: '¿Eliminar a «Zoe»?' })
  expect(within(dialog).getByLabelText('Sus bloques pasan a')).toHaveValue('g')
  await user.click(within(dialog).getByRole('button', { name: 'Aceptar' }))
  expect(api.deleteUser).toHaveBeenCalledWith('z', 'g')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('sin genéricos avisa y no deja aceptar; sin bloques no hace falta', async () => {
  const user = userEvent.setup()
  api.listMembers.mockResolvedValue([members[0], members[2], member('y', 'Yago')])
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Eliminar a Zoe' }))
  expect(screen.getByRole('dialog')).toHaveTextContent('Crea antes un usuario genérico')
  expect(screen.getByRole('button', { name: 'Aceptar' })).toBeDisabled()
  await user.click(screen.getByRole('button', { name: 'Cancelar' }))
  await user.click(screen.getByRole('button', { name: 'Eliminar a Yago' }))
  await user.click(screen.getByRole('button', { name: 'Aceptar' }))
  expect(api.deleteUser).toHaveBeenCalledWith('y', null)
})

test('si falla, lo dice y no cierra', async () => {
  const user = userEvent.setup()
  api.deleteUser.mockRejectedValueOnce(new Error('No se pudo eliminar el usuario'))
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Eliminar a Zoe' }))
  await user.click(screen.getByRole('button', { name: 'Aceptar' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo eliminar el usuario')
  expect(screen.getByRole('dialog')).toBeInTheDocument()
})
