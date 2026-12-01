import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'

const api = vi.hoisted(() => ({ listMembers: vi.fn(), deleteUser: vi.fn(async (_id: string) => {}) }))
vi.mock('../data/members.ts', () => api)

const { UsersPage } = await import('./UsersPage.tsx')

const members = [
  { id: 'a', name: 'Ana', isAdmin: true, joinedAt: '2026-01-05T10:00:00Z', problems: 3 },
  { id: 'z', name: 'Zoe', isAdmin: false, joinedAt: '2026-02-01T10:00:00Z', problems: 1 },
]
const renderPage = () => render(<MemoryRouter><UsersPage /></MemoryRouter>)

beforeEach(() => {
  vi.clearAllMocks()
  api.listMembers.mockResolvedValue(members)
})

test('lista los miembros; al admin no se le puede eliminar', async () => {
  renderPage()
  const rows = within(await screen.findByRole('list', { name: 'Usuarios' })).getAllByRole('listitem')
  expect(rows).toHaveLength(2)
  expect(rows[0]).toHaveTextContent('Ana')
  expect(rows[0]).toHaveTextContent('Administrador')
  expect(rows[0]).toHaveTextContent('3 bloques')
  expect(within(rows[0]!).queryByRole('button')).not.toBeInTheDocument()
  expect(rows[1]).toHaveTextContent('1 bloque')
})

test('eliminar pide escribir el nombre y explica qué se pierde', async () => {
  const user = userEvent.setup()
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Eliminar a Zoe' }))
  const dialog = screen.getByRole('dialog', { name: 'Eliminar a «Zoe»' })
  expect(dialog).toHaveTextContent('Sus bloques publicados pasan a tu nombre')
  const confirm = within(dialog).getByRole('button', { name: 'Eliminar para siempre' })
  expect(confirm).toBeDisabled()
  await user.type(within(dialog).getByLabelText('Escribe su nombre'), 'zoe')
  expect(confirm).toBeDisabled()
  await user.clear(within(dialog).getByLabelText('Escribe su nombre'))
  await user.type(within(dialog).getByLabelText('Escribe su nombre'), 'Zoe')
  api.listMembers.mockResolvedValue([members[0]])
  await user.click(confirm)
  expect(api.deleteUser).toHaveBeenCalledWith('z')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(screen.queryByText('Zoe')).not.toBeInTheDocument()
})

test('si falla, lo dice y no cierra', async () => {
  const user = userEvent.setup()
  api.deleteUser.mockRejectedValueOnce(new Error('No se pudo eliminar el usuario'))
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Eliminar a Zoe' }))
  await user.type(screen.getByLabelText('Escribe su nombre'), 'Zoe')
  await user.click(screen.getByRole('button', { name: 'Eliminar para siempre' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo eliminar el usuario')
  expect(screen.getByRole('dialog')).toBeInTheDocument()
})
