import { useState, type FormEvent } from 'react'
import { logAscent } from '../data/ascents.ts'
import { MAX_ATTEMPTS } from '../lib/attempts.ts'
import { FONT_GRADES } from '../lib/grades.ts'
import { BoltIcon } from '../ui/BoltIcon.tsx'
import { MenuSelect } from '../ui/MenuSelect.tsx'
import { Sheet } from '../ui/Sheet.tsx'

type AscentSheetProps = { problemId: string; grade: number; onClose: () => void; onSaved: (grade: number) => void }

/** Apuntar una ascensión: estrellas, intentos y el grado que propone quien la hace. */
export function AscentSheet({ problemId, grade: initialGrade, onClose, onSaved }: AscentSheetProps) {
  const [stars, setStars] = useState(0)
  const [grade, setGrade] = useState(initialGrade)
  const [attempts, setAttempts] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!stars) return setError('Elige las estrellas')
    if (!attempts) return setError('Elige en cuántos intentos')
    setBusy(true)
    setError(null)
    try {
      await logAscent({ problemId, stars, grade, attempts })
      onSaved(grade)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo apuntar la ascensión')
      setBusy(false)
    }
  }

  // Mientras guarda no se cierra: reabrirla permitiría apuntar lo mismo dos veces
  const close = () => { if (!busy) onClose() }

  return (
    <Sheet title="¡Hecho!" onClose={close}>
      <form onSubmit={submit}>
        <div className="stars" role="group" aria-label="Estrellas">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" aria-label={n === 1 ? '1 estrella' : `${n} estrellas`}
              aria-pressed={stars === n} className={n <= stars ? 'on' : ''}
              onClick={() => { setStars(n); setError(null) }}>
              {n <= stars ? '★' : '☆'}
            </button>
          ))}
        </div>
        <div className="attempts" role="group" aria-label="Intentos">
          <button type="button" className="flash" aria-label="Flash" aria-pressed={attempts === 1}
            onClick={() => { setAttempts(1); setError(null) }}><BoltIcon />Flash</button>
          <div className="attempts-row">
            {Array.from({ length: MAX_ATTEMPTS - 1 }, (_, i) => i + 2).map((n) => (
              <button key={n} type="button" aria-pressed={attempts === n}
                aria-label={n === MAX_ATTEMPTS ? '10 o más intentos' : `${n} intentos`}
                onClick={() => { setAttempts(n); setError(null) }}>
                {n === MAX_ATTEMPTS ? `${n}+` : n}
              </button>
            ))}
          </div>
        </div>
        <label>
          Grado propuesto
          <MenuSelect label="Grado propuesto" chosen={[String(grade)]} options={FONT_GRADES.map((g, i) => ({ value: String(i), label: g }))} onChange={([v]) => setGrade(Number(v))} />
        </label>
        {error && <p role="alert" className="error">{error}</p>}
        <div className="sheet-actions">
          <button type="submit" disabled={busy}>Apuntar</button>
          <button type="button" className="link" disabled={busy} onClick={close}>Cancelar</button>
        </div>
      </form>
    </Sheet>
  )
}
