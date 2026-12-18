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

test('hacia el trabajo suena agudo y sube; hacia el descanso, grave y baja', async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  render(<Timer steps={steps} sets={2} reps={1} name="Colgado" />)
  await user.click(screen.getByRole('button', { name: /Empezar/ }))
  // «Prepárate» (5 s) acaba en trabajo: pitidos medios y el «ta-DÁ» que sube (660, 990)
  await pass(5400)
  expect(heard).toContain(520)
  expect(heard.slice(-2)).toEqual([660, 990])
  heard.length = 0
  // el trabajo acaba en descanso: pitidos graves y el «DÁ-ta» que baja (880, 520)
  await pass(5400)
  expect(heard).toContain(300)
  expect(heard.slice(-2)).toEqual([880, 520])
  expect(document.querySelector('.phase-ring')).toBeNull() // en el descanso aún no hay borde: faltan más de 3 s
})
