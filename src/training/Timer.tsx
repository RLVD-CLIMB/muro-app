import { useEffect, useRef, useState } from 'react'
import type { TimerStep } from '../lib/training.ts'

const LABEL = { work: 'Trabajo', rest: 'Descanso', setRest: 'Descanso entre series', manual: '' } as const
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

let audio: AudioContext | null = null
/** iOS solo deja sonar el audio que se crea o se reanuda al tocar: se llama desde los botones. */
function unlock() {
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') audio.resume().catch(() => {})
  } catch { /* sin audio */ }
}
/** Pitido corto; agudo al cambiar de paso. Sin sonido si el navegador no deja. */
function beep(high: boolean) {
  try {
    if (!audio) return
    const o = audio.createOscillator()
    const g = audio.createGain()
    o.frequency.value = high ? 880 : 440
    g.gain.value = 0.2
    o.connect(g).connect(audio.destination)
    o.start()
    o.stop(audio.currentTime + (high ? 0.3 : 0.12))
  } catch { /* sin audio */ }
}

/** Temporizador de un ejercicio: trabajo, descansos y series, con sonido, vibración y la pantalla encendida. */
export function Timer({ steps, sets, reps }: { steps: TimerStep[]; sets: number | string; reps: number }) {
  const [i, setI] = useState(0)
  const [left, setLeft] = useState(steps[0]?.seconds ?? 0)
  const [running, setRunning] = useState(false)
  const endAt = useRef(0)
  const step = steps[i]

  const go = (next: number, run: boolean) => {
    setI(next)
    setLeft(steps[next]?.seconds ?? 0)
    const timed = Boolean(steps[next]?.seconds)
    setRunning(run && timed)
    if (run && timed) endAt.current = Date.now() + steps[next]!.seconds! * 1000
  }

  // Cuenta contra el reloj, no por ticks: así no se retrasa si el móvil va lento
  useEffect(() => {
    if (!running) return
    const id = setInterval(() => {
      const s = Math.max(0, Math.ceil((endAt.current - Date.now()) / 1000))
      setLeft((old) => {
        if (s !== old && s > 0 && s <= 3) beep(false)
        return s
      })
      if (s === 0) {
        beep(true)
        navigator.vibrate?.(300)
        go(i + 1, true)
      }
    }, 200)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `go` depende de `i`, que ya está
  }, [running, i])

  // Pantalla encendida mientras corre (Safari 16.4+, Chrome)
  useEffect(() => {
    if (!running || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | undefined
    navigator.wakeLock.request('screen').then((l) => { lock = l }).catch(() => {})
    return () => { lock?.release().catch(() => {}) }
  }, [running])

  if (!step) {
    return (
      <div className="timer done">
        <strong>¡Hecho!</strong>
        <button type="button" className="link" onClick={() => go(0, false)}>Otra vez</button>
      </div>
    )
  }
  const where = `Serie ${step.set} de ${sets}${reps > 1 ? ` · rep ${step.rep} de ${reps}` : ''}${step.optional ? ' · opcional' : ''}`
  // Cumplido el mínimo del rango, se puede dejar aquí
  const enough = step.optional || (step.kind === 'setRest' && steps[i + 1]?.optional)
  const stop = enough && <button type="button" className="link" onClick={() => go(steps.length, false)}>Terminar aquí</button>
  return (
    <div className={`timer ${step.kind}`}>
      {step.kind === 'manual' ? (
        <>
          <strong>{where}</strong>
          <button type="button" onClick={() => { unlock(); beep(true); go(i + 1, true) }}>Serie hecha</button>
          {stop}
        </>
      ) : (
        <>
          <span className="timer-label">{LABEL[step.kind]}</span>
          <span role="timer" aria-live="off" className="timer-clock">{clock(left)}</span>
          <span className="muted">{where}</span>
          <div className="row-buttons">
            {running
              ? <button type="button" className="secondary" onClick={() => setRunning(false)}>Pausa</button>
              : <button type="button" onClick={() => { unlock(); endAt.current = Date.now() + left * 1000; setRunning(true) }}>{left === step.seconds && i === 0 ? 'Empezar' : 'Seguir'}</button>}
            <button type="button" className="link" onClick={() => go(i + 1, running || step.kind !== 'work')}>Saltar</button>
            {stop}
          </div>
        </>
      )}
    </div>
  )
}
