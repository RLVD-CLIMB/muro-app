import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'

const api = vi.hoisted(() => ({
  listGradePoints: vi.fn(async () => ({}) as Record<number, number>), saveGradePoints: vi.fn(async (..._a: unknown[]) => {}),
}))
vi.mock('../data/gradePoints.ts', () => api)
const { GradePointsPage } = await import('./GradePointsPage.tsx')

const renderPage = () => render(<MemoryRouter><GradePointsPage /></MemoryRouter>)
beforeEach(() => { vi.clearAllMocks(); api.listGradePoints.mockResolvedValue({ 4: 10, 10: 30 }) })

test('un valor por grado, con los guardados y, si falta uno, el de partida', async () => {
  renderPage()
  expect(await screen.findByLabelText('Puntos de 7A')).toHaveValue(30)
  expect(screen.getByLabelText('Puntos de 6A')).toHaveValue(10)
  expect(screen.getByLabelText('Puntos de 7A+')).toHaveValue(24)
})

test('se cambia un valor y se guarda la tabla entera', async () => {
  const user = userEvent.setup()
  renderPage()
  const input = await screen.findByLabelText('Puntos de 6A')
  await user.clear(input)
  await user.type(input, '15')
  await user.click(screen.getByRole('button', { name: 'Guardar' }))
  const saved = api.saveGradePoints.mock.calls[0]![0] as Record<number, number>
  expect(saved[4]).toBe(15)
  expect(saved[10]).toBe(30)
  expect(Object.keys(saved)).toHaveLength(22)
  expect(await screen.findByText('Guardado')).toBeInTheDocument()
})

test('Restablecer vuelve a los de partida, y no deja guardar un número fuera de 0 a 1000', async () => {
  const user = userEvent.setup()
  renderPage()
  await screen.findByLabelText('Puntos de 7A')
  await user.click(screen.getByRole('button', { name: 'Restablecer' }))
  expect(screen.getByLabelText('Puntos de 7A')).toHaveValue(22)
  await user.clear(screen.getByLabelText('Puntos de 6A'))
  await user.type(screen.getByLabelText('Puntos de 6A'), '5000')
  await user.click(screen.getByRole('button', { name: 'Guardar' }))
  expect(api.saveGradePoints).not.toHaveBeenCalled()
  expect(screen.getByRole('alert')).toHaveTextContent('entre 0 y 1000')
})
