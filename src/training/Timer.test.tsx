import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Timer } from './Timer.tsx'

/** Empezar y esperar a que pase la cuenta atrás de preparación. */
async function begin(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: /Empezar/ }))
  await act(async () => { vi.advanceTimersByTime(5300) })
}

const set = (n: number) => ({ kind: 'manual' as const, seconds: null, set: n, rep: 1 })
const rest = (n: number) => ({ kind: 'setRest' as const, seconds: 90, set: n, rep: 1 })

beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true }) })
afterEach(() => { vi.useRealTimers() })

test('cuenta el trabajo y pasa solo al descanso; avisa vibrando', async () => {
  const vibrate = vi.fn()
  Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true })
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  render(<Timer steps={[{ kind: 'work', seconds: 7, set: 1, rep: 1 }, { kind: 'rest', seconds: 3, set: 1, rep: 1 }]} sets={1} reps={2} />)
  expect(screen.getByText('Prepárate')).toBeInTheDocument()
  await begin(user)
  expect(screen.getByText('Trabaja')).toBeInTheDocument()
  expect(screen.getByRole('timer')).toHaveTextContent('0:07')
  await act(async () => { vi.advanceTimersByTime(7100) })
  expect(screen.getByText('Descansa')).toBeInTheDocument()
  expect(vibrate).toHaveBeenCalled()
})

test('una serie sin tiempo se marca a mano y luego corre el descanso', async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  render(<Timer steps={[set(1), rest(1), set(2)]} sets={2} reps={1} />)
  expect(screen.getByText('Serie 1 de 2')).toBeInTheDocument()
  await begin(user)
  await user.click(screen.getByRole('button', { name: /Serie hecha/ }))
  expect(screen.getByText('Descansa')).toBeInTheDocument()
  expect(screen.getByRole('timer')).toHaveTextContent('1:30')
  await user.click(screen.getByRole('button', { name: 'Saltar' }))
  expect(screen.getByText('Serie 2 de 2')).toBeInTheDocument()
})

test('la figura se ve mientras no hay cuenta atrás; con reloj, solo el reloj', async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  render(<Timer steps={[set(1), rest(1), set(2)]} sets={2} reps={1} figure={(hidden) => <i data-testid="figura" hidden={hidden} />} />)
  const figure = () => screen.getByTestId('figura')
  expect(figure()).toBeVisible()
  await user.click(screen.getByRole('button', { name: /Empezar/ }))
  expect(figure()).not.toBeVisible() // «Prepárate»
  await act(async () => { vi.advanceTimersByTime(5300) })
  expect(figure()).toBeVisible()
  await user.click(screen.getByRole('button', { name: /Serie hecha/ }))
  expect(figure()).not.toBeVisible()
})

test('la pregunta sale una vez, en el último descanso, y el reloj sigue sin pasar solo al siguiente', async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  const over = vi.fn()
  render(<Timer steps={[set(1), rest(1), set(2), { ...rest(2), seconds: 60 }]} sets={2} reps={1} onOver={over} after={<p>Luego: Press</p>} end={() => <p>¿Qué tal ha ido?</p>} />)
  await begin(user)
  await user.click(screen.getByRole('button', { name: /Serie hecha/ }))
  expect(screen.queryByText('¿Qué tal ha ido?')).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Saltar' }))
  await user.click(screen.getByRole('button', { name: /Serie hecha/ }))
  expect(screen.getByText('¿Qué tal ha ido?')).toBeInTheDocument()
  expect(screen.getByText('Luego: Press')).toBeInTheDocument()
  expect(screen.getByRole('timer')).toHaveTextContent('1:00')
  await act(async () => { vi.advanceTimersByTime(20100) })
  expect(screen.getByRole('timer')).toHaveTextContent('0:40')
  await act(async () => { vi.advanceTimersByTime(90000) })
  expect(screen.getByRole('timer')).toHaveTextContent('0:00')
  expect(screen.getByText('¿Qué tal ha ido?')).toBeInTheDocument()
  expect(over).toHaveBeenCalledTimes(1)
})

test('con un rango de series se puede hacer otra, hasta el máximo; el descanso que corre es el suyo', async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  const over = vi.fn()
  render(<Timer steps={[set(1), rest(1), set(2), rest(2)]} sets={1} reps={1} onOver={over}
    end={({ sets, more }) => <><p>{`${sets} hechas`}</p>{more && <button type="button" onClick={more}>Hacer otra</button>}</>} />)
  await begin(user)
  await user.click(screen.getByRole('button', { name: /Serie hecha/ }))
  expect(screen.getByText('1 hechas')).toBeInTheDocument()
  await act(async () => { vi.advanceTimersByTime(30100) })
  await user.click(screen.getByRole('button', { name: 'Hacer otra' }))
  expect(screen.queryByText('1 hechas')).not.toBeInTheDocument()
  expect(screen.getByRole('timer')).toHaveTextContent('1:00') // no vuelve a empezar
  await act(async () => { vi.advanceTimersByTime(60400) })
  expect(screen.getByText('Serie 2 de 2')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: /Serie hecha/ }))
  expect(screen.getByText('2 hechas')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Hacer otra' })).not.toBeInTheDocument()
  expect(over).toHaveBeenCalledTimes(2)
})

test('si el descanso ya se acabó, la serie extra da tiempo a colocarse', async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  const hang = (n: number) => ({ kind: 'work' as const, seconds: 10, set: n, rep: 1 })
  render(<Timer steps={[hang(1), { ...rest(1), seconds: 5 }, hang(2)]} sets={1} reps={1} end={({ more }) => more && <button type="button" onClick={more}>Hacer otra</button>} />)
  await begin(user)
  await act(async () => { vi.advanceTimersByTime(10300) })
  await act(async () => { vi.advanceTimersByTime(20000) })
  await user.click(screen.getByRole('button', { name: 'Hacer otra' }))
  expect(screen.getByRole('timer', { name: 'Empieza en' })).toHaveTextContent('5')
  await act(async () => { vi.advanceTimersByTime(5300) })
  expect(screen.getByText('Trabaja')).toBeInTheDocument()
  expect(screen.getByRole('timer')).toHaveTextContent('0:10')
})

test('sin series ni tiempo se marca como hecho', async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  render(<Timer steps={[]} sets={1} reps={1} end={() => <p>¿Qué tal ha ido?</p>} />)
  await user.click(screen.getByRole('button', { name: '✓ Hecho' }))
  expect(screen.getByText('¿Qué tal ha ido?')).toBeInTheDocument()
  expect(screen.queryByRole('timer')).not.toBeInTheDocument()
})

test('un ejercicio ya acabado se abre en la pregunta, sin reloj', () => {
  render(<Timer steps={[set(1), rest(1)]} sets={1} reps={1} finished end={() => <p>¿Qué tal ha ido?</p>} />)
  expect(screen.getByText('¿Qué tal ha ido?')).toBeInTheDocument()
  expect(screen.queryByRole('timer')).not.toBeInTheDocument()
})

test('la pantalla sigue encendida desde la preparación hasta que acaba el último descanso', async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  const release = vi.fn(async () => {}), request = vi.fn(async () => ({ release }))
  Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true })
  render(<Timer steps={[set(1), { ...rest(1), seconds: 5 }]} sets={1} reps={1} />)
  await user.click(screen.getByRole('button', { name: /Empezar/ }))
  expect(request).toHaveBeenCalledTimes(1)
  await act(async () => { vi.advanceTimersByTime(5300) })
  await user.click(screen.getByRole('button', { name: /Serie hecha/ })) // una serie a mano no la apaga
  expect(release).not.toHaveBeenCalled()
  // Al volver de otra app, el móvil la ha soltado: se pide otra vez
  document.dispatchEvent(new Event('visibilitychange'))
  expect(request).toHaveBeenCalledTimes(2)
  await act(async () => { vi.advanceTimersByTime(5300) })
  expect(release).toHaveBeenCalled()
  delete (navigator as { wakeLock?: unknown }).wakeLock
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
