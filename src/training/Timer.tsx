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
export function Timer({ steps, sets, reps, onDone }: { steps: TimerStep[]; sets: number; reps: number; onDone?: () => void }) {
  // Se empieza con el mínimo de series (`sets`); los pasos llegan hasta el máximo del rango
  const [allowed, setAllowed] = useState(sets)
  const max = steps.at(-1)?.set ?? sets
  /** Ese paso ya es de una serie extra: antes hay que preguntar cuánto ha costado. */
  const extra = (n: number) => {
    const s = steps[n]
    return Boolean(s) && allowed < max && (s!.set > allowed || (s!.kind === 'setRest' && s!.set === allowed))
  }
  const [i, setI] = useState(0)
  const [left, setLeft] = useState(steps[0]?.seconds ?? 0)
  const [running, setRunning] = useState(false)
  const endAt = useRef(0)
  const step = steps[i]
  const done = !step
  // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al llegar al final
  useEffect(() => { if (done) onDone?.() }, [done])

  const go = (next: number, run: boolean) => {
    setI(next)
    setLeft(steps[next]?.seconds ?? 0)
    const timed = Boolean(steps[next]?.seconds) && !extra(next)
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
        <button type="button" className="link" onClick={() => { setAllowed(sets); go(0, false) }}>Otra vez</button>
      </div>
    )
  }
  if (extra(i)) {
    return (
      <div className="timer">
        <strong>¿Cuánto te ha costado la última repetición?</strong>
        <span className="muted">Si es menos de 7, haces otra serie (hasta {max}).</span>
        <div className="rpe" role="group" aria-label="Esfuerzo de la última repetición">
          {Array.from({ length: 10 }, (_, k) => k + 1).map((n) => (
            <button key={n} type="button" onClick={() => {
              if (n >= 7) return go(steps.length, false)
              unlock()
              setAllowed(allowed + 1)
              if (step.seconds) {
                endAt.current = Date.now() + step.seconds * 1000
                setRunning(true)
              }
            }}>{n}</button>
          ))}
        </div>
      </div>
    )
  }
  const where = `Serie ${step.set} de ${allowed}${reps > 1 ? ` · rep ${step.rep} de ${reps}` : ''}`
  return (
    <div className={`timer ${step.kind}`}>
      {step.kind === 'manual' ? (
        <>
          <strong>{where}</strong>
          <button type="button" onClick={() => { unlock(); beep(true); go(i + 1, true) }}>Serie hecha</button>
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
            </div>
        </>
      )}
    </div>
  )
}
