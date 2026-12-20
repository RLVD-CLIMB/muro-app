import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import type { BadgeDef } from '../lib/badges.ts'
import { choose, menuOptions } from '../test/menu.ts'

const api = vi.hoisted(() => ({
  listBadgeDefs: vi.fn(async () => [] as BadgeDef[]), createBadgeDef: vi.fn(async (..._a: unknown[]) => {}), deleteBadgeDef: vi.fn(async (..._a: unknown[]) => {}),
  updateBadgeDef: vi.fn(async (..._a: unknown[]) => {}),
}))
vi.mock('../data/badges.ts', () => api)
const { BadgesPage } = await import('./BadgesPage.tsx')

const renderPage = () => render(<MemoryRouter><BadgesPage /></MemoryRouter>)
beforeEach(() => { vi.clearAllMocks(); api.listBadgeDefs.mockResolvedValue([]) })

test('sin insignias creadas lo dice, y se crea una con su regla', async () => {
  const user = userEvent.setup()
  renderPage()
  expect(await screen.findByText(/Todavía no hay ninguna guardada/)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Insignia nueva' }))
  await user.type(screen.getByLabelText('Nombre'), 'Constante')
  await user.type(screen.getByLabelText('Símbolo'), '💪')
  await choose(user, 'Qué mide', 'Bloques distintos en total')
  await user.clear(screen.getByLabelText('Cuántos'))
  await user.type(screen.getByLabelText('Cuántos'), '50')
  await user.click(screen.getByRole('button', { name: 'Crear insignia' }))
  expect(api.createBadgeDef).toHaveBeenCalledWith({ name: 'Constante', icon: '💪', kind: 'bloques', target: 50 })
})

test('las de grado piden el grado y no un número', async () => {
  const user = userEvent.setup()
  renderPage()
  await screen.findByText(/Todavía no hay ninguna guardada/)
  await user.click(screen.getByRole('button', { name: 'Insignia nueva' }))
  await user.type(screen.getByLabelText('Nombre'), 'Primer 7C')
  await user.type(screen.getByLabelText('Símbolo'), '🧗')
  await choose(user, 'Qué mide', 'Hacer un bloque de un grado o más')
  expect(screen.queryByLabelText('Cuántos')).not.toBeInTheDocument()
  await choose(user, 'Grado', '7C')
  await user.click(screen.getByRole('button', { name: 'Crear insignia' }))
  expect(api.createBadgeDef).toHaveBeenCalledWith({ name: 'Primer 7C', icon: '🧗', kind: 'grado', target: 1, grade: 14 })
})

test('sin nombre o sin símbolo no crea nada', async () => {
  const user = userEvent.setup()
  renderPage()
  await screen.findByText(/Todavía no hay ninguna guardada/)
  await user.click(screen.getByRole('button', { name: 'Insignia nueva' }))
  await user.click(screen.getByRole('button', { name: 'Crear insignia' }))
  expect(screen.getByRole('alert')).toHaveTextContent('nombre y un símbolo')
  expect(api.createBadgeDef).not.toHaveBeenCalled()
})

test('borrar pide confirmación', async () => {
  const user = userEvent.setup()
  api.listBadgeDefs.mockResolvedValue([{ id: 'x', icon: '💪', kind: 'bloques', target: 50, name: 'Constante' }])
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  renderPage()
  const list = await screen.findByRole('list', { name: 'Insignias' })
  await user.click(within(list).getByRole('button', { name: 'Editar Constante' }))
  await user.click(screen.getByRole('button', { name: 'Borrar Constante' }))
  expect(api.deleteBadgeDef).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Borrar Constante' }))
  expect(api.deleteBadgeDef).toHaveBeenCalledWith('x')
  expect(confirm).toHaveBeenCalledTimes(2)
})

test('se ven todas, con su regla, y se editan: el formulario se rellena y guarda los cambios', async () => {
  const user = userEvent.setup()
  api.listBadgeDefs.mockResolvedValue([
    { id: 'a', icon: '🏅', kind: 'mes', target: 10, name: '10 en un mes' },
    { id: 'b', icon: '⛰️', kind: 'grado', target: 1, grade: 12, name: 'Primer 7B' },
  ])
  renderPage()
  const list = await screen.findByRole('list', { name: 'Insignias' })
  expect(within(list).getAllByRole('listitem')).toHaveLength(2)
  expect(within(list).getByText(/Hacer un bloque de un grado o más: 7B/)).toBeInTheDocument()
  await user.click(within(list).getByRole('button', { name: 'Editar 10 en un mes' }))
  expect(screen.getByRole('heading', { level: 2, name: 'Editar insignia' })).toBeInTheDocument()
  expect(screen.getByLabelText('Nombre')).toHaveValue('10 en un mes')
  await user.clear(screen.getByLabelText('Cuántos'))
  await user.type(screen.getByLabelText('Cuántos'), '12')
  await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))
  expect(api.updateBadgeDef).toHaveBeenCalledWith('a', { name: '12 en un mes', icon: '🏅', kind: 'mes', target: 12 })
  expect(api.createBadgeDef).not.toHaveBeenCalled()
})

test('ofrece las veinte formas de medir', async () => {
  const user = userEvent.setup()
  renderPage()
  await screen.findByText(/Todavía no hay ninguna guardada/)
  await user.click(screen.getByRole('button', { name: 'Insignia nueva' }))
  expect(await menuOptions(user, 'Qué mide')).toHaveLength(20)
})

test('al cambiar el grado de «Primer 7B», su nombre sigue a la regla y se guarda', async () => {
  const user = userEvent.setup()
  api.listBadgeDefs.mockResolvedValue([{ id: 'b', icon: '⛰️', kind: 'grado', target: 1, grade: 12, name: 'Primer 7B' }])
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Editar Primer 7B' }))
  await choose(user, 'Grado', '6A')
  expect(screen.getByLabelText('Nombre')).toHaveValue('Primer 6A')
  await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))
  expect(api.updateBadgeDef).toHaveBeenCalledWith('b', { name: 'Primer 6A', icon: '⛰️', kind: 'grado', target: 1, grade: 4 })
})

test('un nombre puesto a mano no se pisa al cambiar la regla', async () => {
  const user = userEvent.setup()
  api.listBadgeDefs.mockResolvedValue([{ id: 'b', icon: '⛰️', kind: 'grado', target: 1, grade: 12, name: 'Mi montaña' }])
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Editar Mi montaña' }))
  await choose(user, 'Grado', '6A')
  expect(screen.getByLabelText('Nombre')).toHaveValue('Mi montaña')
})

test.each([['0'], ['-3'], ['1001'], ['abc'], ['']])('un número raro (%j) no crea nada y avisa', async (value) => {
  const user = userEvent.setup()
  renderPage()
  await screen.findByText(/Todavía no hay ninguna guardada/)
  await user.click(screen.getByRole('button', { name: 'Insignia nueva' }))
  await user.type(screen.getByLabelText('Nombre'), 'Prueba')
  await user.type(screen.getByLabelText('Símbolo'), '💪')
  const count = screen.getByLabelText('Cuántos')
  await user.clear(count)
  if (value) await user.type(count, value)
  await user.click(screen.getByRole('button', { name: 'Crear insignia' }))
  expect(screen.getByRole('alert')).toHaveTextContent('El número va de 1 a 1000')
  expect(api.createBadgeDef).not.toHaveBeenCalled()
})

test('un nombre o un símbolo de solo espacios no vale; un decimal se redondea hacia abajo', async () => {
  const user = userEvent.setup()
  renderPage()
  await screen.findByText(/Todavía no hay ninguna guardada/)
  await user.click(screen.getByRole('button', { name: 'Insignia nueva' }))
  await user.type(screen.getByLabelText('Nombre'), '   ')
  await user.type(screen.getByLabelText('Símbolo'), '💪')
  await user.click(screen.getByRole('button', { name: 'Crear insignia' }))
  expect(screen.getByRole('alert')).toHaveTextContent('nombre y un símbolo')
  await user.clear(screen.getByLabelText('Nombre'))
  await user.type(screen.getByLabelText('Nombre'), 'Doce')
  await user.clear(screen.getByLabelText('Cuántos'))
  await user.type(screen.getByLabelText('Cuántos'), '12.9')
  await user.click(screen.getByRole('button', { name: 'Crear insignia' }))
  expect(api.createBadgeDef).toHaveBeenCalledWith({ name: 'Doce', icon: '💪', kind: 'bloques', target: 12 })
})

test('si la base falla al guardar o al borrar, lo dice y la lista sigue', async () => {
  const user = userEvent.setup()
  api.listBadgeDefs.mockResolvedValue([{ id: 'b', icon: '🏅', kind: 'mes', target: 10, name: '10 en un mes' }])
  api.deleteBadgeDef.mockRejectedValueOnce(new Error('No se pudo borrar la insignia'))
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Editar 10 en un mes' }))
  await user.click(screen.getByRole('button', { name: 'Borrar 10 en un mes' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo borrar la insignia')
  expect(screen.getByRole('list', { name: 'Insignias' })).toBeInTheDocument()
})
