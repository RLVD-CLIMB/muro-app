import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const api = vi.hoisted(() => ({
  listClimbLogs: vi.fn(async () => [] as unknown[]),
  saveClimbLog: vi.fn(async (..._a: unknown[]) => {}),
  deleteClimbLog: vi.fn(async (..._a: unknown[]) => {}),
}))
vi.mock('../data/training.ts', () => api)
const { ClimbList } = await import('./Climbs.tsx')

test('apuntar un día de bloque con los pegues y el grado más duro', async () => {
  const user = userEvent.setup()
  render(<ClimbList clientId="u1" today="2027-01-09" />)
  await user.click(await screen.findByRole('button', { name: '+ Apuntar' }))
  await user.click(screen.getByRole('button', { name: 'Uno más' }))
  await user.click(screen.getByRole('button', { name: 'Uno más' }))
  await user.click(screen.getByRole('button', { name: 'Ayer' }))
  await user.click(screen.getByRole('button', { name: 'Guardar' }))
  expect(api.saveClimbLog).toHaveBeenCalledWith({ date: '2027-01-08', kind: 'bloque', place: '', items: [{ g: 4, a: 3, s: true }] })
})

test('en largos se cuentan largos, y la semana se resume en una línea', async () => {
  const user = userEvent.setup()
  api.listClimbLogs.mockResolvedValue([{ id: '1', client_id: 'u1', date: '2027-01-05', kind: 'bloque', place: '', items: [{ g: 4, a: 12, s: true }] }])
  render(<ClimbList clientId="u1" today="2027-01-09" />)
  expect(await screen.findByText('Esta semana: 1 día')).toBeInTheDocument()
  expect(screen.getByText('mejor 6A · 12 pegues')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: '+ Apuntar' }))
  await user.click(screen.getByRole('button', { name: 'Largos' }))
  await user.click(screen.getByRole('button', { name: 'Uno más' }))
  await user.click(screen.getByRole('button', { name: 'Guardar' }))
  expect(api.saveClimbLog).toHaveBeenCalledWith({ date: '2027-01-09', kind: 'largos', place: '', items: [{ g: 4, a: 1, s: true }, { g: 4, a: 1, s: true }] })
})
