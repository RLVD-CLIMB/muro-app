import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const api = vi.hoisted(() => ({
  listClimbLogs: vi.fn(async () => [] as unknown[]),
  saveClimbLog: vi.fn(async (..._a: unknown[]) => {}),
  deleteClimbLog: vi.fn(async (..._a: unknown[]) => {}),
}))
vi.mock('../data/training.ts', () => api)
const { ClimbList } = await import('./Climbs.tsx')

test('apuntar un día de bloque con el sitio, los pegues y si salió', async () => {
  const user = userEvent.setup()
  render(<ClimbList clientId="u1" today="2027-01-09" />)
  await user.click(await screen.findByRole('button', { name: '+ Apuntar escalada' }))
  await user.type(screen.getByLabelText('Dónde'), 'Urduliz')
  await user.clear(screen.getByLabelText('Pegues 1'))
  await user.type(screen.getByLabelText('Pegues 1'), '4')
  await user.click(screen.getByRole('button', { name: '+ Añadir bloque' }))
  await user.click(screen.getByRole('button', { name: 'Salió 2' }))
  await user.click(screen.getByRole('button', { name: 'Guardar' }))
  expect(api.saveClimbLog).toHaveBeenCalledWith({ date: '2027-01-09', kind: 'bloque', place: 'Urduliz', items: [{ g: 4, a: 4, s: true }, { g: 4, a: 4, s: false }] })
})

test('en largos solo se pide el grado de cada uno', async () => {
  const user = userEvent.setup()
  render(<ClimbList clientId="u1" today="2027-01-09" />)
  await user.click(await screen.findByRole('button', { name: '+ Apuntar escalada' }))
  await user.click(screen.getByRole('button', { name: 'Largos' }))
  expect(screen.queryByLabelText('Pegues 1')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: '+ Añadir largo' })).toBeInTheDocument()
})
