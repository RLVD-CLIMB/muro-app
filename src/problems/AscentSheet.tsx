import { useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthProvider.tsx'
import { useBasic } from '../auth/useBasic.ts'
import { logAscent } from '../data/ascents.ts'
import { MAX_ATTEMPTS } from '../lib/attempts.ts'
import { FONT_GRADES } from '../lib/grades.ts'
import { BoltIcon } from '../ui/BoltIcon.tsx'
import { MenuSelect } from '../ui/MenuSelect.tsx'
import { Sheet } from '../ui/Sheet.tsx'
import { toast } from '../ui/toast.ts'
import { doneToast } from './doneToast.ts'

type AscentSheetProps = { problemId: string; name?: string; grade: number; isPrivate?: boolean; onClose: () => void; onSaved: (grade: number) => void }

/** Apuntar una ascensión: estrellas, intentos y el grado que propone quien la hace. */
export function AscentSheet({ problemId, name, grade: initialGrade, isPrivate, onClose, onSaved }: AscentSheetProps) {
  const [stars, setStars] = useState(0)
  const [grade, setGrade] = useState(initialGrade)
  const [attempts, setAttempts] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const basic = useBasic()
  const userId = useAuth().profile?.id

  const missing = [!attempts && 'intentos', !stars && 'estrellas'].filter(Boolean).join(' y ')

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (missing) return
    setBusy(true)
    setError(null)
    try {
      const waiting = await logAscent({ problemId, stars, grade, attempts })
      onSaved(grade)
      if (waiting) toast('Guardado: se enviará al volver la red')
      else if (userId) void doneToast(userId, problemId)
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

  return (
    <Sheet title="¡Hecho!" onClose={close}>
      <form onSubmit={submit}>
        {name && <p className="sub">{name} · {FONT_GRADES[initialGrade]}</p>}
        <p className="q">¿En cuántos intentos?</p>
        <div className="attempts" role="group" aria-label="Intentos">
          <button type="button" aria-label="Flash" aria-pressed={attempts === 1}
            onClick={() => { setAttempts(1); setError(null) }}><BoltIcon />Flash</button>
          {Array.from({ length: MAX_ATTEMPTS - 1 }, (_, i) => i + 2).map((n) => (
            <button key={n} type="button" aria-pressed={attempts === n}
              aria-label={n === MAX_ATTEMPTS ? '10 o más intentos' : `${n} intentos`}
              onClick={() => { setAttempts(n); setError(null) }}>
              {n === MAX_ATTEMPTS ? `${n}+` : n}
            </button>
          ))}
        </div>
        <p className="q">¿Qué te ha parecido?</p>
        <div className="stars" role="group" aria-label="Estrellas">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" aria-label={n === 1 ? '1 estrella' : `${n} estrellas`}
              aria-pressed={stars === n} className={n <= stars ? 'on' : ''}
              onClick={() => { setStars(n); setError(null) }}>
              {n <= stars ? '★' : '☆'}
            </button>
          ))}
        </div>
        <label>
          Grado que le darías
          <MenuSelect label="Grado propuesto" chosen={[String(grade)]} options={FONT_GRADES.map((g, i) => ({ value: String(i), label: g }))} onChange={([v]) => setGrade(Number(v))} />
        </label>
        {error && <p role="alert" className="error">{error}</p>}
        <div className="sheet-actions">
          <button type="submit" disabled={busy || Boolean(missing)}>Apuntar</button>
          <p className="missing" role="status">{missing && `Te falta: ${missing}`}</p>
        </div>
      </form>
    </Sheet>
  )
}
