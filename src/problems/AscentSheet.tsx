import { useState, type FormEvent, type ReactNode } from 'react'
import { useAuth } from '../auth/AuthProvider.tsx'
import { useBasic } from '../auth/useBasic.ts'
import { logAscent } from '../data/ascents.ts'
import { MAX_ATTEMPTS } from '../lib/attempts.ts'
import { FONT_GRADES } from '../lib/grades.ts'
import { BoltIcon } from '../ui/BoltIcon.tsx'
import { Sheet } from '../ui/Sheet.tsx'
import { doneResult, type DoneResult } from './doneResult.ts'

type AscentSheetProps = {
  problemId: string
  name?: string
  grade: number
  isPrivate?: boolean
  /** A dónde se vuelve al cerrar */
  back?: string
  /** Pasar al bloque siguiente, donde lo haya */
  onNext?: () => void
  onClose: () => void
  /** En cuanto está guardada; la pantalla sigue abierta con lo ganado hasta `onClose` */
  onSaved: (grade: number) => void
}

const STAR = 'M12 2.600l2.900 5.900 6.500.950-4.700 4.600 1.100 6.450L12 17.450 6.200 20.500l1.100-6.450-4.700-4.600 6.500-.950z'

/** − valor + */
function Stepper({ label, value, min, max, show, less, more, onChange }: {
  label: string; value: number; min: number; max: number; show: ReactNode; less: string; more: string; onChange: (n: number) => void
}) {
  return (
    <div className="done-row" role="group" aria-label={label}>
      <strong>{label}</strong>
      <span className="done-step">
        <button type="button" aria-label={less} disabled={value <= min} onClick={() => onChange(value - 1)}>−</button>
        <b aria-live="polite">{show}</b>
        <button type="button" aria-label={more} disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
      </span>
    </div>
  )
}

/** Apuntar una ascensión a pantalla completa: intentos, nota y grado; al guardar, lo que se ha ganado. */
export function AscentSheet({ problemId, name, grade: initialGrade, isPrivate, back = 'Volver al muro', onNext, onClose, onSaved }: AscentSheetProps) {
  const [stars, setStars] = useState(0)
  const [grade, setGrade] = useState(initialGrade)
  const [attempts, setAttempts] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState<'enviada' | 'en espera' | null>(null)
  const [won, setWon] = useState<DoneResult | null>(null)
  const basic = useBasic()
  const userId = useAuth().profile?.id

  const missing = [!attempts && 'intentos', !stars && 'nota'].filter(Boolean).join(' y ')

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (missing) return
    setBusy(true)
    setError(null)
    try {
      const waiting = await logAscent({ problemId, stars, grade, attempts })
      onSaved(grade)
      setSaved(waiting ? 'en espera' : 'enviada')
      setBusy(false)
      // Si no se puede calcular, basta con «Apuntado»
      if (!waiting && userId) doneResult(userId, problemId).then(setWon, () => {})
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo apuntar la ascensión')
      setBusy(false)
    }
  }

  // Mientras guarda no se cierra: reabrirla permitiría apuntar lo mismo dos veces
  const close = () => { if (!busy) onClose() }

  // Sin Básica solo se apunta en paredes públicas. Avisar al abrir, no después de rellenarlo (la base lo rechaza igualmente)
  if (!basic && isPrivate) {
    return (
      <Sheet title="¡Hecho!" onClose={onClose}>
        <p>Esta pared es privada: puedes ver los bloques, pero para apuntar hace falta la Básica.</p>
        <div className="sheet-actions"><button type="button" onClick={onClose}>Entendido</button></div>
      </Sheet>
    )
  }

  if (saved) {
    const lines = saved === 'enviada' ? won?.lines ?? [] : [['📶', 'Se enviará sola cuando vuelva la red']]
    return (
      <Sheet full x title={saved === 'enviada' ? 'Apuntado' : 'Guardado en el móvil'} onClose={onClose}>
        <span className="done-ring ok" aria-hidden="true"><svg viewBox="0 0 24 24"><path pathLength="1" d="M5 12.5l4.5 4.5L19 7.5" /></svg></span>
        <p className="sub">{[name, FONT_GRADES[grade]].filter(Boolean).join(' · ')}</p>
        <div className="won" role="status">
          {Boolean(won?.points) && <strong className="won-points">+{won!.points} pts</strong>}
          {lines.length > 0 && <ul>{lines.map(([icon, text]) => <li key={text}><span aria-hidden="true">{icon}</span>{text}</li>)}</ul>}
        </div>
        <div className="done-end">
          {onNext && <button type="button" className="done-go" onClick={onNext}>Siguiente bloque</button>}
          <button type="button" className={onNext ? 'link' : 'done-go'} onClick={onClose}>{back}</button>
        </div>
      </Sheet>
    )
  }

  return (
    <Sheet full x title="¡Hecho!" onClose={close}>
      <span className="done-ring" aria-hidden="true">{FONT_GRADES[initialGrade]}</span>
      {name && <p className="sub">{name}</p>}
      <form onSubmit={submit}>
        <div className="done-rows">
          <Stepper label="Intentos" value={attempts} min={0} max={MAX_ATTEMPTS} less="Menos intentos" more="Más intentos"
            show={attempts ? attempts === 1 ? <><BoltIcon />Flash</> : attempts === MAX_ATTEMPTS ? `${attempts}+` : String(attempts) : '–'}
            onChange={(n) => { setAttempts(n); setError(null) }} />
          <div className="done-row">
            <strong>Nota</strong>
            <div className="stars" role="group" aria-label="Estrellas">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" aria-label={n === 1 ? '1 estrella' : `${n} estrellas`}
                  aria-pressed={stars === n} className={n <= stars ? 'on' : ''}
                  onClick={() => { setStars(n); setError(null) }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={STAR} /></svg></button>
              ))}
            </div>
          </div>
          <Stepper label="Grado" value={grade} min={0} max={FONT_GRADES.length - 1} less="Bajar grado" more="Subir grado"
            show={FONT_GRADES[grade]!} onChange={setGrade} />
        </div>
        {error && <p role="alert" className="error">{error}</p>}
        <button type="submit" className="done-go" disabled={busy || Boolean(missing)}>{missing ? `Pon ${missing}` : 'Apuntar'}</button>
      </form>
    </Sheet>
  )
}
