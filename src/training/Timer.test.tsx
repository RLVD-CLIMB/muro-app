import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Timer } from './Timer.tsx'

beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true }) })
afterEach(() => { vi.useRealTimers() })

test('cuenta el trabajo y pasa solo al descanso; avisa vibrando', async () => {
  const vibrate = vi.fn()
  Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true })
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  render(<Timer steps={[{ kind: 'work', seconds: 7, set: 1, rep: 1 }, { kind: 'rest', seconds: 3, set: 1, rep: 1 }]} sets={1} reps={2} />)
  expect(screen.getByRole('timer')).toHaveTextContent('0:07')
  expect(screen.getByText('Trabajo')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Empezar' }))
  await act(async () => { vi.advanceTimersByTime(7100) })
  expect(screen.getByText('Descanso')).toBeInTheDocument()
  expect(vibrate).toHaveBeenCalled()
  await act(async () => { vi.advanceTimersByTime(3100) })
  expect(screen.getByText('¡Hecho!')).toBeInTheDocument()
})

test('una serie sin tiempo se marca a mano y luego corre el descanso', async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  render(<Timer steps={[{ kind: 'manual', seconds: null, set: 1, rep: 1 }, { kind: 'setRest', seconds: 90, set: 1, rep: 1 }, { kind: 'manual', seconds: null, set: 2, rep: 1 }]} sets={2} reps={1} />)
  expect(screen.getByText('Serie 1 de 2')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Serie hecha' }))
  expect(screen.getByText('Descanso entre series')).toBeInTheDocument()
  expect(screen.getByRole('timer')).toHaveTextContent('1:30')
  await user.click(screen.getByRole('button', { name: 'Saltar' }))
  expect(screen.getByText('Serie 2 de 2')).toBeInTheDocument()
})

test('con un rango de series, cumplido el mínimo se puede terminar', async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  render(<Timer steps={[{ kind: 'manual', seconds: null, set: 1, rep: 1 }, { kind: 'manual', seconds: null, set: 2, rep: 1, optional: true }]} sets="1–2" reps={1} />)
  expect(screen.queryByRole('button', { name: 'Terminar aquí' })).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Serie hecha' }))
  expect(screen.getByText('Serie 2 de 1–2 · opcional')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Terminar aquí' }))
  expect(screen.getByText('¡Hecho!')).toBeInTheDocument()
})
