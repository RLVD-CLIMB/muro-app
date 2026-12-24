import { trainingSoundOn, vibrate } from '../lib/sound.ts'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { effortOf } from '../lib/session.ts'
import { SET_EFFORTS, type TimerStep } from '../lib/training.ts'

/** Lo que le costó, en tres botones; el número es el que se guarda. */
export function Efforts({ value, onPick, label, hints = ['Me sobraba', 'Como debía', 'Casi no puedo'] }: { value?: number | null; onPick: (v: number) => void; label: string; hints?: string[] }) {
  return (
    <div className="efforts" role="group" aria-label={label}>
      {SET_EFFORTS.map(([v, l], i) => (
        <button key={v} type="button" data-lvl={v} aria-pressed={value != null && effortOf(value)[0] === v} onClick={() => onPick(v)}>
          <b>{l}</b><small>{hints[i]}</small>
        </button>
      ))}
    </div>
  )
}
/** Segundos para ponerse en posición antes de cada ejercicio. */
export const PREP_S = 5
/** Hacia un descanso se avisa distinto que cuando se va a trabajar. */
const isRest = (s?: TimerStep) => s?.kind === 'rest' || s?.kind === 'setRest'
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

/** Lo hecho al acabar; `more` hace otra serie, si el plan pide un rango y aún queda. */
export type Ended = { sets: number; more?: () => void }
const Ending = ({ render, ...t }: Ended & { render: (t: Ended) => ReactNode }) => render(t)

/**
 * Un ejercicio de principio a fin: trabajo, descansos y series, con sonido, vibración y la pantalla encendida.
 * El nombre, el escenario (la figura o el reloj), la serie y los botones están siempre en el mismo sitio.
 */
export function Timer({ steps, sets, reps, verb = 'Trabaja', name, facts, howto, wall, figure, send, after, finished = false, end, onOver, onProgress }: {
  /** Sin pasos (el plan no dice series ni tiempo) se marca como hecho y ya está. */
  steps: TimerStep[]; sets: number; reps: number
  /** La orden en grande mientras trabaja («Cuelga»), lo que toca en una línea y cómo se hace. */
  verb?: string; name?: string; facts?: string; howto?: ReactNode
  /** Botón para ver los bloques del muro que tocan. */
  wall?: ReactNode
  /** La figura del ejercicio; se esconde mientras manda el reloj. */
  figure?: (hidden: boolean) => ReactNode
  /** En el descanso entre series: mandar la que se acaba de hacer. */
  send?: (set: number) => ReactNode
  /** Lo que viene luego: sale en el último descanso, encima de la pregunta (`end`). */
  after?: ReactNode; end?: (t: Ended) => ReactNode
  /** Ya estaba acabado: se abre en la pregunta. */
  finished?: boolean
  onOver?: () => void; onProgress?: (fraction: number) => void
}) {
  const max = steps.at(-1)?.set ?? sets
  // Se empieza con el mínimo de series (`sets`); los pasos llegan hasta el máximo del rango
  const [allowed, setAllowed] = useState(finished ? max : sets)
  const [i, setI] = useState(finished ? steps.length : 0)
  const [left, setLeft] = useState(finished ? 0 : steps[0]?.seconds ?? 0)
  const [running, setRunning] = useState(false)
  const [started, setStarted] = useState(finished)
  /** Segundos que quedan de la cuenta atrás antes de empezar el ejercicio; null si no se está preparando. */
  const [prep, setPrep] = useState<number | null>(null)
  const endAt = useRef(0)
  const prepEnd = useRef(0)
  const step = steps[i]
  /** Ya no queda trabajo: como mucho, el último descanso. */
  const over = started && !steps.slice(i).some((s) => !isRest(s) && s.set <= allowed)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al cambiar de paso
  useEffect(() => { if (steps.length) onProgress?.(Math.min(1, i / steps.length)) }, [i])
  // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al llegar al final
  useEffect(() => { if (over) onOver?.() }, [over])

  const go = (next: number, run: boolean) => {
    const s = steps[next]
    const timed = Boolean(s?.seconds) && (isRest(s) || s!.set <= allowed)
    setI(next)
    setLeft(s?.seconds ?? 0)
    setRunning(run && timed)
    if (run && timed) endAt.current = Date.now() + s!.seconds! * 1000
  }

  /** Arranca el ejercicio de verdad (tras la cuenta atrás) o reanuda tras una pausa. */
  const begin = () => {
    setStarted(true)
    if (step?.seconds) {
      endAt.current = Date.now() + left * 1000
      setRunning(true)
    }
  }
  const prepare = () => {
    prepEnd.current = Date.now() + PREP_S * 1000
    setPrep(PREP_S)
  }
  const more = () => {
    unlock()
    setAllowed(allowed + 1)
    if (running) return // el descanso que corre ya es el de esa serie
    go(isRest(step) ? i + 1 : i, false)
    setStarted(false)
    prepare()
  }

  // Cuenta contra el reloj, no por ticks: así no se retrasa si el móvil va lento
  useEffect(() => {
    if (!running) return
    const toRest = isRest(steps[i + 1])
    const id = setInterval(() => {
      const s = Math.max(0, Math.ceil((endAt.current - Date.now()) / 1000))
      setLeft((old) => {
        if (s !== old && s > 0 && s <= 3) { beep(toRest ? 'tickRest' : 'tickWork'); vibrate(15) }
        return s
      })
      if (s === 0) {
        beep(toRest ? 'rest' : 'work')
        buzz(toRest)
        if (over) setRunning(false) // al siguiente ejercicio se pasa tocando el botón
        else go(i + 1, true)
      }
    }, 200)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `go` depende de `i` y de las series que tocan (`over`), que ya están
  }, [running, i, over])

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

  // Pantalla encendida desde que se empieza hasta que acaba el último descanso (Safari 16.4+, Chrome)
  const awake = prep !== null || (started && (!over || running))
  useEffect(() => {
    if (!awake || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | undefined, off = false
    const ask = () => {
      if (document.visibilityState !== 'visible') return
      navigator.wakeLock.request('screen').then((l) => { if (off) l.release().catch(() => {}); else lock = l }).catch(() => {})
    }
    ask()
    document.addEventListener('visibilitychange', ask) // al irse a otra app, el móvil la suelta
    return () => { off = true; document.removeEventListener('visibilitychange', ask); lock?.release().catch(() => {}) }
  }, [awake])

  if (over) {
    const resting = isRest(step)
    const soon = running && left > 0 && left <= 3
    return (
      <div className={`pl rest fin${soon ? ' soon-work' : ''}`}>
        <p className="shout">{resting && left > 0 ? 'Descansa' : '¡Hecho!'}</p>
        {soon && <span key={left} className="phase-ring" aria-hidden="true" />}
        {resting && <div className="mid"><p key={soon ? left : 'run'} role="timer" aria-live="off" className={`digits${soon ? ' beat' : ''}`}>{clock(left)}</p></div>}
        <div className="esc">{after}</div>
        {end && <Ending render={end} sets={allowed} more={allowed < max ? more : undefined} />}
      </div>
    )
  }

  const resting = isRest(step)
  const phase = !started ? 'ready' : resting ? 'rest' : 'work'
  const word = !step ? 'Tu turno' : !started ? 'Prepárate' : resting ? 'Descansa' : step.kind === 'manual' ? 'Tu turno' : verb
  // Pantalla blanca durante «Prepárate»; en los últimos 3 s de cada cuenta atrás, borde de color y número que late:
  // naranja si lo siguiente es trabajar, azul si es descansar
  const digits = prep !== null || (started && step?.seconds != null)
  const shown = prep ?? left
  const soon = (prep !== null || (running && digits)) && shown > 0 && shown <= 3
  const countdown = `${prep !== null ? ' prep' : ''}${soon ? (prep === null && isRest(steps[i + 1]) ? ' soon-rest' : ' soon-work') : ''}`
  const next = steps[i + 1]
  const then = !next || next.set > allowed ? 'Es lo último del ejercicio' : isRest(next) ? `Después: descanso ${clock(next.seconds ?? 0)}`
    : next.set === step!.set ? `Después: repetición ${next.rep}` : `Después: serie ${next.set}`
  return (
    <div className={`pl ${phase}${countdown}`}>
      <p className="shout">{word}</p>
      {soon && <span key={shown} className="phase-ring" aria-hidden="true" />}
      <div className="ej">
        {name && <h2>{name}</h2>}
        {facts && <small>{facts}</small>}
        {wall}
      </div>
      <div className="esc">
        {figure?.(digits)}
        {digits && <p key={prep ?? (soon ? left : 'run')} role="timer" aria-label={prep !== null ? 'Empieza en' : undefined} aria-live="off" className={`digits${soon ? ' beat' : ''}`}>{prep ?? clock(left)}</p>}
      </div>
      {started && step?.kind === 'setRest' && send?.(step.set)}
      <div className="serie">
        {step && (
          <>
            {allowed > 1 && allowed <= 10 && <div className="puntos" aria-hidden="true">{Array.from({ length: allowed }, (_, n) => <i key={n} className={n < step.set ? 'on' : ''} />)}</div>}
            <b>{`Serie ${step.set} de ${allowed}`}</b>
          </>
        )}
        {started || prep !== null ? <small>{reps > 1 && `Repetición ${step!.rep} de ${reps} · `}{then}</small> : howto && <small className="howto">{howto}</small>}
      </div>
      {!step ? (
        <div className="ctrl"><button type="button" className="go" onClick={() => setStarted(true)}>✓ Hecho</button></div>
      ) : prep !== null ? (
        <div className="ctrl"><button type="button" className="go alt" onClick={() => { prepEnd.current = 0 }}>Empezar ya</button></div>
      ) : !started ? (
        <div className="ctrl"><button type="button" className="go" onClick={() => { unlock(); prepare() }}>▷ Empezar</button></div>
      ) : step.kind === 'manual' ? (
        <div className="ctrl"><button type="button" className="go" onClick={() => { unlock(); beep(isRest(next) ? 'rest' : 'work'); go(i + 1, true) }}>✓ Serie hecha</button></div>
      ) : (
        <div className="ctrl two">
          {running
            ? <button type="button" className="go" onClick={() => setRunning(false)}>Pausa</button>
            : <button type="button" className="go" onClick={() => { unlock(); begin() }}>Seguir</button>}
          <button type="button" className="go alt" onClick={() => go(i + 1, running || step.kind !== 'work')}>Saltar</button>
        </div>
      )}
    </div>
  )
}
