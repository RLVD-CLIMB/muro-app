import { trainingSoundOn, vibrate } from '../lib/sound.ts'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { SET_EFFORTS, type TimerStep } from '../lib/training.ts'

/** Lo que le costó, en tres botones; el número es el que se guarda. */
export function Efforts({ value, onPick, label }: { value?: number | null; onPick: (v: number) => void; label: string }) {
  const hint = ['Me sobraba', 'Como debía', 'Casi no puedo']
  return (
    <div className="efforts" role="group" aria-label={label}>
      {SET_EFFORTS.map(([v, l], i) => (
        <button key={v} type="button" data-lvl={v} aria-pressed={value != null && (v === 5 ? value < 7 : v === 7 ? value >= 7 && value < 9 : value >= 9)} onClick={() => onPick(v)}>
          <b>{l}</b><small>{hint[i]}</small>
        </button>
      ))}
    </div>
  )
}
/** Segundos para ponerse en posición antes de cada ejercicio. */
export const PREP_S = 5
/** El paso siguiente es un descanso: se avisa distinto que cuando se va a trabajar. */
const goesToRest = (next?: TimerStep) => next?.kind === 'rest' || next?.kind === 'setRest'
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

let audio: AudioContext | null = null
/** iOS solo deja sonar el audio que se crea o se reanuda al tocar: se llama desde los botones. */
function unlock() {
  try {
    // «ambient»: se mezcla con la música de otras apps (Spotify). A cambio, el iPhone en silencio tampoco deja oír
    // los pitidos: la web no ofrece las dos cosas a la vez
    const session = (navigator as { audioSession?: { type: string } }).audioSession
    if (session) session.type = 'ambient'
    audio ??= new AudioContext()
    if (audio.state === 'suspended') audio.resume().catch(() => {})
  } catch { /* sin audio */ }
}
/**
 * Los avisos suenan distinto según a qué fase se va, para saberlo sin mirar la pantalla:
 * hacia el trabajo, pitidos medios y al final una nota aguda; hacia el descanso, los mismos pitidos y al final dos notas que bajan.
 */
type Cue = 'tickWork' | 'work' | 'tickRest' | 'rest'
function tone(freq: number, at: number, length: number, type: OscillatorType) {
  const o = audio!.createOscillator()
  const g = audio!.createGain()
  o.type = type
  o.frequency.value = freq
  g.gain.value = 0.2
  o.connect(g).connect(audio!.destination)
  o.start(at)
  o.stop(at + length)
}
function beep(cue: Cue) {
  try {
    if (!audio || !trainingSoundOn()) return
    const t = audio.currentTime
    if (cue === 'tickWork') tone(520, t, 0.12, 'sine')
    else if (cue === 'work') tone(990, t, 0.4, 'sine')
    else if (cue === 'tickRest') tone(520, t, 0.12, 'sine')
    else { tone(784, t, 0.2, 'sine'); tone(523, t + 0.2, 0.5, 'sine') }
  } catch { /* sin audio */ }
}
const buzz = (toRest: boolean) => vibrate(toRest ? [120, 80, 120] : 300)

/** Temporizador de un ejercicio: trabajo, descansos y series, con sonido, vibración y la pantalla encendida. */
export function Timer({ steps, sets, reps, verb = 'Trabaja', name, onInfo, wall, facts = [], after, howto, onDone, onSetEffort, onProgress }: {
  steps: TimerStep[]; sets: number; reps: number; onDone?: () => void
  /** La orden en grande mientras trabaja («Cuelga»), los datos fijos, lo que viene luego y cómo se hace. */
  verb?: string; facts?: [string, string][]; after?: ReactNode; howto?: ReactNode
  /** Con nombre, se dibuja la tarjeta del ejercicio (con sus datos fijos y el botón de cómo se hace) y esos datos no se repiten debajo. */
  name?: string; onInfo?: () => void
  /** Botón de la tarjeta para ver los bloques del muro que tocan. */
  wall?: ReactNode
  onSetEffort?: (set: number, effort: number) => void; onProgress?: (fraction: number) => void
}) {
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
  const [answered, setAnswered] = useState<number[]>([]) // series cuya pregunta de esfuerzo ya se contestó o se saltó
  const [started, setStarted] = useState(false)
  /** Segundos que quedan de la cuenta atrás antes de empezar el ejercicio; null si no se está preparando. */
  const [prep, setPrep] = useState<number | null>(null)
  const endAt = useRef(0)
  const prepEnd = useRef(0)
  const step = steps[i]
  // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al cambiar de paso
  useEffect(() => { onProgress?.(Math.min(1, i / steps.length)) }, [i])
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

  /** Arranca el ejercicio de verdad (tras la cuenta atrás) o reanuda tras una pausa. */
  const begin = () => {
    setStarted(true)
    if (step?.seconds) {
      endAt.current = Date.now() + left * 1000
      setRunning(true)
    }
  }

  // Cuenta contra el reloj, no por ticks: así no se retrasa si el móvil va lento
  useEffect(() => {
    if (!running) return
    const toRest = goesToRest(steps[i + 1])
    const id = setInterval(() => {
      const s = Math.max(0, Math.ceil((endAt.current - Date.now()) / 1000))
      setLeft((old) => {
        if (s !== old && s > 0 && s <= 3) { beep(toRest ? 'tickRest' : 'tickWork'); vibrate(15) }
        return s
      })
      if (s === 0) {
        beep(toRest ? 'rest' : 'work')
        buzz(toRest)
        go(i + 1, true)
      }
    }, 200)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `go` depende de `i`, que ya está
  }, [running, i])

  // Cuenta atrás de preparación: se empieza al terminar, no al tocar
  useEffect(() => {
    if (prep === null) return
    const id = setInterval(() => {
      const s = Math.max(0, Math.ceil((prepEnd.current - Date.now()) / 1000))
      if (s > 0) {
        setPrep((old) => { if (old !== s && s <= 3) { beep('tickWork'); vibrate(15) } return s })
        return
      }
      beep('work')
      buzz(false)
      setPrep(null)
      begin()
    }, 200)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `begin` solo usa el paso actual, que no cambia durante la cuenta
  }, [prep === null])

  // Pantalla encendida mientras corre (Safari 16.4+, Chrome)
  useEffect(() => {
    if (!running || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | undefined
    navigator.wakeLock.request('screen').then((l) => { lock = l }).catch(() => {})
    return () => { lock?.release().catch(() => {}) }
  }, [running])

  if (!step) {
    return (
      <div className="pl ready">
        <p className="shout">¡Hecho!</p>
        {onDone && <button type="button" className="go" onClick={onDone}>Continuar</button>}
        <button type="button" className="go alt" onClick={() => { setAllowed(sets); setAnswered([]); setStarted(false); go(0, false) }}>Otra vez</button>
      </div>
    )
  }
  const asking = extra(i) // antes de una serie extra se pregunta cuánto ha costado la última
  const resting = step.kind === 'rest' || step.kind === 'setRest'
  const phase = !started ? 'ready' : resting ? 'rest' : 'work'
  const word = !started ? 'Prepárate' : resting ? 'Descansa' : step.kind === 'manual' ? 'Tu turno' : verb
  const all: [string, string][] = [[`${step.set}/${allowed}`, 'serie'], ...(reps > 1 ? [[`${step.rep}/${reps}`, 'repetición'] as [string, string]] : []), ...(name ? [] : facts)]
  const cardFacts = facts.map(([v, l]) => `${v} ${l}`).join(' · ')
  // Pantalla blanca durante «Prepárate»; en los últimos 3 s de cada cuenta atrás, borde de color y número que late:
  // naranja si lo siguiente es trabajar, azul si es descansar
  const shown = prep ?? left
  const soon = (prep !== null || (running && step.seconds && step.kind !== 'manual')) && shown > 0 && shown <= 3
  const toRestNext = prep === null && goesToRest(steps[i + 1])
  const countdown = `${prep !== null ? ' prep' : ''}${soon ? (toRestNext ? ' soon-rest' : ' soon-work') : ''}`
  const next = steps[i + 1]
  const then = !next || next.set > allowed ? 'Es lo último del ejercicio' : next.seconds && next.kind !== 'work' ? `Después: descanso ${clock(next.seconds)}` : `Después: serie ${next.set}`
  const ask = onSetEffort && started && step.kind === 'setRest' && !answered.includes(step.set)
  const start = () => {
    unlock()
    if (started) return begin()
    prepEnd.current = Date.now() + PREP_S * 1000
    setPrep(PREP_S)
  }
  return (
    <div className={`pl ${phase}${countdown}`}>
      <p className="shout">{word}</p>
      {soon && <span key={shown} className="phase-ring" aria-hidden="true" />}
      <div className="mid">
        {name && <ExerciseCard name={name} facts={cardFacts} onInfo={onInfo}>{wall}</ExerciseCard>}
        {prep !== null
          ? <p key={prep} role="timer" aria-label="Empieza en" className={`digits${soon ? ' beat' : ''}`}>{prep}</p>
          : name && !started ? null // sin empezar, la tarjeta sola en el centro: sus datos ya están en ella
          : step.seconds && step.kind !== 'manual'
          ? <p key={soon ? left : 'run'} role="timer" aria-live="off" className={`digits${soon ? ' beat' : ''}`}>{clock(left)}</p>
          : <p className="digits text">{`Serie ${step.set}`}</p>}
      </div>
      <div className="facts">{all.map(([v, l]) => <div key={l}><b>{v}</b><small>{l}</small></div>)}</div>
      <div className="after"><b>{then}</b>{!name && after}</div>
      {prep !== null ? (
        <div className="ctrl"><button type="button" className="go alt" onClick={() => { prepEnd.current = 0 }}>Empezar ya</button></div>
      ) : !started ? (
        <div className="ctrl">
          {howto && <p className="howto">{howto}</p>}
          <button type="button" className="go" onClick={start}>▷ Empezar</button>
        </div>
      ) : step.kind === 'manual' ? (
        <div className="ctrl"><button type="button" className="go" onClick={() => { unlock(); beep(goesToRest(next) ? 'rest' : 'work'); go(i + 1, true) }}>✓ Serie hecha</button></div>
      ) : (
        <div className="ctrl two">
          {running
            ? <button type="button" className="go" onClick={() => setRunning(false)}>Pausa</button>
            : <button type="button" className="go" onClick={start}>Seguir</button>}
          <button type="button" className="go alt" onClick={() => go(i + 1, running || step.kind !== 'work')}>Saltar</button>
        </div>
      )}
      {asking ? (
        <div className="run-sheet">
          <h3>¿Cuánto te ha costado la última serie?</h3>
          <p className="muted">{`Si te sobraba, haces otra (hasta ${max}).`}</p>
          <Efforts label="Esfuerzo de la última serie" onPick={(n) => {
            onSetEffort?.(allowed, n)
            setAnswered([...answered, allowed])
            if (n >= 7) return go(steps.length, false)
            unlock()
            setAllowed(allowed + 1)
            if (step.seconds) {
              endAt.current = Date.now() + step.seconds * 1000
              setRunning(true)
            }
          }} />
        </div>
      ) : ask && (
        <div className="run-sheet">
          <h3>{`Serie ${step.set} hecha`}</h3>
          <p className="muted">¿Qué tal ha ido? Descanso: <b>{clock(left)}</b></p>
          <Efforts label={`¿Qué tal la serie ${step.set}?`} onPick={(v) => { onSetEffort(step.set, v); setAnswered([...answered, step.set]) }} />
          <button type="button" className="sheet-skip" aria-label="Saltar la pregunta" onClick={() => setAnswered([...answered, step.set])}>Saltar</button>
        </div>
      )}
    </div>
  )
}

/** Tarjeta del ejercicio que toca: su nombre, sus datos fijos y el botón de cómo se hace. */
export function ExerciseCard({ name, facts, onInfo, children }: { name: string; facts?: string; onInfo?: () => void; children?: ReactNode }) {
  return (
    <div className="ex-card">
      {onInfo && <button type="button" className="round" aria-label="Cómo se hace" onClick={onInfo}>i</button>}
      <h2>{name}</h2>
      {facts && <small>{facts}</small>}
      {children}
    </div>
  )
}
