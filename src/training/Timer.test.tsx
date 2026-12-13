import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Timer } from './Timer.tsx'

/** Empezar y esperar a que pase la cuenta atrás de preparación. */
async function begin(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: /Empezar/ }))
  await act(async () => { vi.advanceTimersByTime(5300) })
}

beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true }) })
afterEach(() => { vi.useRealTimers() })

test('cuenta el trabajo y pasa solo al descanso; avisa vibrando', async () => {
  const vibrate = vi.fn()
  Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true })
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  render(<Timer steps={[{ kind: 'work', seconds: 7, set: 1, rep: 1 }, { kind: 'rest', seconds: 3, set: 1, rep: 1 }]} sets={1} reps={2} />)
  expect(screen.getByRole('timer')).toHaveTextContent('0:07')
  expect(screen.getByText('Prepárate')).toBeInTheDocument()
  await begin(user)
  expect(screen.getByText('Trabaja')).toBeInTheDocument()
  await act(async () => { vi.advanceTimersByTime(7100) })
  expect(screen.getByText('Descansa')).toBeInTheDocument()
  expect(vibrate).toHaveBeenCalled()
  await act(async () => { vi.advanceTimersByTime(3100) })
  expect(screen.getByText('¡Hecho!')).toBeInTheDocument()
})

test('una serie sin tiempo se marca a mano y luego corre el descanso', async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  render(<Timer steps={[{ kind: 'manual', seconds: null, set: 1, rep: 1 }, { kind: 'setRest', seconds: 90, set: 1, rep: 1 }, { kind: 'manual', seconds: null, set: 2, rep: 1 }]} sets={2} reps={1} />)
  expect(screen.getByText('1/2')).toBeInTheDocument()
  await begin(user)
  await user.click(screen.getByRole('button', { name: /Serie hecha/ }))
  expect(screen.getByText('Descansa')).toBeInTheDocument()
  expect(screen.getByRole('timer')).toHaveTextContent('1:30')
  await user.click(screen.getByRole('button', { name: 'Saltar' }))
  expect(screen.getByText('2/2')).toBeInTheDocument()
})

test('con un rango de series, si la última repetición cuesta menos de 7 se hace otra', async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  const set = (n: number) => ({ kind: 'manual' as const, seconds: null, set: n, rep: 1 })
  render(<Timer steps={[set(1), set(2), set(3)]} sets={1} reps={1} />)
  await begin(user)
  await user.click(screen.getByRole('button', { name: /Serie hecha/ }))
  await user.click(screen.getByRole('button', { name: /Fácil/ }))
  expect(screen.getByText('2/2')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: /Serie hecha/ }))
  await user.click(screen.getByRole('button', { name: /Justo/ }))
  expect(screen.getByText('¡Hecho!')).toBeInTheDocument()
})

test('el descanso de la serie extra no corre hasta que contestas', async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  render(<Timer steps={[{ kind: 'manual', seconds: null, set: 1, rep: 1 }, { kind: 'setRest', seconds: 60, set: 1, rep: 1 }, { kind: 'manual', seconds: null, set: 2, rep: 1 }]} sets={1} reps={1} />)
  await begin(user)
  await user.click(screen.getByRole('button', { name: /Serie hecha/ }))
  await act(async () => { vi.advanceTimersByTime(90000) })
  await user.click(screen.getByRole('button', { name: /Fácil/ }))
  expect(screen.getByRole('timer')).toHaveTextContent('1:00')
})

test('en el descanso entre series se puede decir qué tal fue, o saltarlo, sin parar el reloj', async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  const effort = vi.fn()
  const set = (n: number) => ({ kind: 'manual' as const, seconds: null, set: n, rep: 1 })
  const rest = (n: number) => ({ kind: 'setRest' as const, seconds: 90, set: n, rep: 1 })
  render(<Timer steps={[set(1), rest(1), set(2), rest(2), set(3)]} sets={3} reps={1} onSetEffort={effort} />)
  await begin(user)
  await user.click(screen.getByRole('button', { name: /Serie hecha/ }))
  await user.click(screen.getByRole('button', { name: /Justo/ }))
  expect(effort).toHaveBeenCalledWith(1, 7)
  expect(screen.queryByRole('group', { name: /Qué tal la serie/ })).not.toBeInTheDocument()
  expect(screen.getByRole('timer')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Saltar' }))
  await user.click(screen.getByRole('button', { name: /Serie hecha/ }))
  await user.click(screen.getByRole('button', { name: 'Saltar la pregunta' }))
  expect(screen.queryByRole('group', { name: /Qué tal la serie/ })).not.toBeInTheDocument()
  expect(effort).toHaveBeenCalledTimes(1)
})

test('tras contestar para la serie extra no vuelve a preguntar por la misma serie', async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  const set = (n: number) => ({ kind: 'manual' as const, seconds: null, set: n, rep: 1 })
  render(<Timer steps={[set(1), { kind: 'setRest', seconds: 60, set: 1, rep: 1 }, set(2)]} sets={1} reps={1} onSetEffort={vi.fn()} />)
  await begin(user)
  await user.click(screen.getByRole('button', { name: /Serie hecha/ }))
  await user.click(screen.getByRole('button', { name: /Fácil/ }))
  expect(screen.queryByRole('group', { name: /Qué tal/ })).not.toBeInTheDocument()
})

test('al acabar se puede continuar, aunque se haya cerrado la hoja del ejercicio', async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  const done = vi.fn()
  render(<Timer steps={[{ kind: 'manual', seconds: null, set: 1, rep: 1 }]} sets={1} reps={1} onDone={done} />)
  await begin(user)
  await user.click(screen.getByRole('button', { name: /Serie hecha/ }))
  await user.click(screen.getByRole('button', { name: 'Continuar' }))
  expect(done).toHaveBeenCalledTimes(2)
})

test('antes de empezar el ejercicio hay una cuenta atrás de 5 segundos, que se puede saltar', async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  render(<Timer steps={[{ kind: 'work', seconds: 10, set: 1, rep: 1 }]} sets={1} reps={1} />)
  await user.click(screen.getByRole('button', { name: /Empezar/ }))
  expect(screen.getByRole('timer', { name: 'Empieza en' })).toHaveTextContent('5')
  expect(screen.getByText('Prepárate')).toBeInTheDocument()
  await act(async () => { vi.advanceTimersByTime(2100) })
  expect(screen.getByRole('timer', { name: 'Empieza en' })).toHaveTextContent('3')
  expect(screen.queryByText('Trabaja')).not.toBeInTheDocument()
  await act(async () => { vi.advanceTimersByTime(3200) })
  expect(screen.getByText('Trabaja')).toBeInTheDocument()
  expect(screen.getByRole('timer')).toHaveTextContent('0:10')
})
test('«Empezar ya» se salta la cuenta atrás', async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  render(<Timer steps={[{ kind: 'work', seconds: 10, set: 1, rep: 1 }]} sets={1} reps={1} />)
  await user.click(screen.getByRole('button', { name: /Empezar/ }))
  await user.click(screen.getByRole('button', { name: 'Empezar ya' }))
  await act(async () => { vi.advanceTimersByTime(400) })
  expect(screen.getByText('Trabaja')).toBeInTheDocument()
})
