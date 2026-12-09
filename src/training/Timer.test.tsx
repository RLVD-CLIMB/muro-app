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

test('con un rango de series, si la última repetición cuesta menos de 7 se hace otra', async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  const set = (n: number) => ({ kind: 'manual' as const, seconds: null, set: n, rep: 1 })
  render(<Timer steps={[set(1), set(2), set(3)]} sets={1} reps={1} />)
  await user.click(screen.getByRole('button', { name: 'Serie hecha' }))
  await user.click(screen.getByRole('button', { name: '6' }))
  expect(screen.getByText('Serie 2 de 2')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Serie hecha' }))
  await user.click(screen.getByRole('button', { name: '7' }))
  expect(screen.getByText('¡Hecho!')).toBeInTheDocument()
})

test('el descanso de la serie extra no corre hasta que contestas', async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  render(<Timer steps={[{ kind: 'manual', seconds: null, set: 1, rep: 1 }, { kind: 'setRest', seconds: 60, set: 1, rep: 1 }, { kind: 'manual', seconds: null, set: 2, rep: 1 }]} sets={1} reps={1} />)
  await user.click(screen.getByRole('button', { name: 'Serie hecha' }))
  await act(async () => { vi.advanceTimersByTime(90000) })
  await user.click(screen.getByRole('button', { name: '5' }))
  expect(screen.getByRole('timer')).toHaveTextContent('1:00')
})
