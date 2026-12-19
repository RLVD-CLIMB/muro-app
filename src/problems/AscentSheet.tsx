import { useState, type FormEvent } from 'react'
import { useBasic } from '../auth/useBasic.ts'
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
  const basic = useBasic()

  const missing = [!attempts && 'los intentos', !stars && 'las estrellas'].filter(Boolean).join(' y ')

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (missing) return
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

  // Avisar al abrir, no después de rellenarlo (la base lo rechaza igualmente)
  if (!basic) {
    return (
      <Sheet title="¡Hecho!" onClose={onClose}>
        <p>Tu cuenta está en solo lectura: puedes ver los bloques, pero no apuntar.</p>
        <div className="sheet-actions"><button type="button" onClick={onClose}>Entendido</button></div>
      </Sheet>
    )
  }

  return (
    <Sheet title="¡Hecho!" onClose={close}>
      <form onSubmit={submit}>
        <p className="sheet-q">¿En cuántos intentos?</p>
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
        <p className="sheet-q">¿Cuántas estrellas?</p>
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
          Grado propuesto
          <MenuSelect label="Grado propuesto" chosen={[String(grade)]} options={FONT_GRADES.map((g, i) => ({ value: String(i), label: g }))} onChange={([v]) => setGrade(Number(v))} />
        </label>
        {error && <p role="alert" className="error">{error}</p>}
        <div className="sheet-actions">
          {missing && <p className="muted small" role="status">Te falta: {missing}</p>}
          <button type="submit" disabled={busy || Boolean(missing)}>Apuntar</button>
          <button type="button" className="link" disabled={busy} onClick={close}>Cancelar</button>
        </div>
      </form>
    </Sheet>
  )
}
