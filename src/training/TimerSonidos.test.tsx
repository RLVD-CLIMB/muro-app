import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Timer } from './Timer.tsx'

// Registra las notas que suenan, para comprobar que cada fase avisa distinto
const heard: number[] = []
class FakeAudio {
  state = 'running'
  currentTime = 0
  destination = {}
  resume() { return Promise.resolve() }
  createGain() { return { gain: { value: 0 }, connect: (n: unknown) => n } }
  createOscillator() {
    const o = { type: '', frequency: { value: 0 }, connect: (n: unknown) => n, start: () => heard.push(o.frequency.value), stop: () => {} }
    return o
  }
}

beforeEach(() => { heard.length = 0; vi.stubGlobal('AudioContext', FakeAudio); vi.useFakeTimers({ shouldAdvanceTime: true }) })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

// avanza el reloj de 200 en 200 ms, como el temporizador, dejando que React pinte entre medias
const pass = async (ms: number) => { for (let t = 0; t < ms; t += 200) await act(async () => { vi.advanceTimersByTime(200) }) }

const steps = [{ kind: 'work', seconds: 5, set: 1, rep: 1 }, { kind: 'rest', seconds: 5, set: 1, rep: 1 }, { kind: 'work', seconds: 5, set: 2, rep: 1 }] as never

test('hacia el trabajo acaba en una nota aguda; hacia el descanso, en dos que bajan', async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  render(<Timer steps={steps} sets={2} reps={1} name="Colgado" />)
  const session = { type: 'auto' }
  vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { audioSession: session }))
  await user.click(screen.getByRole('button', { name: /Empezar/ }))
  // Se mezcla con la música de otras apps (Spotify) en vez de cortarla
  expect(session.type).toBe('ambient')
  // «Prepárate» (5 s) acaba en trabajo: pitidos medios y una sola nota aguda (990)
  await pass(5400)
  expect(heard).toContain(520)
  expect(heard.at(-1)).toBe(990)
  heard.length = 0
  // el trabajo acaba en descanso: pitidos graves y dos notas que bajan (784, 523)
  await pass(5400)
  expect(heard).toContain(520)
  expect(heard.slice(-2)).toEqual([784, 523])
  expect(document.querySelector('.phase-ring')).toBeNull() // en el descanso aún no hay borde: faltan más de 3 s
})

test('silenciado no suena; el sonido del entreno es independiente del de la app', async () => {
  const { setAppMuted, setTrainingSound, trainingSoundOn } = await import('../lib/sound.ts')
  setAppMuted(true)
  expect(trainingSoundOn()).toBe(false) // sigue a la app hasta que se toca el botón
  setTrainingSound(true)
  expect(trainingSoundOn()).toBe(true) // app silenciada, entreno activado
  setTrainingSound(false)
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  render(<Timer steps={steps} sets={2} reps={1} name="Colgado" />)
  await user.click(screen.getByRole('button', { name: /Empezar/ }))
  await pass(5400)
  expect(heard).toEqual([])
})

test('la vibración se puede apagar desde el perfil', async () => {
  const { setVibration, vibrate } = await import('../lib/sound.ts')
  const buzz = vi.fn()
  Object.defineProperty(navigator, 'vibrate', { value: buzz, configurable: true })
  vibrate(10)
  expect(buzz).toHaveBeenCalledTimes(1)
  setVibration(false)
  vibrate(10)
  expect(buzz).toHaveBeenCalledTimes(1)
})
