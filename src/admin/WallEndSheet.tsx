import { useState, type FormEvent } from 'react'
import { Sheet } from '../ui/Sheet.tsx'

/** El último día de una pared. Opcional: al montarla casi nunca se sabe. */
export function WallEndSheet({ name, initial, onSave, onClose }: {
  name: string; initial: string | null; onSave: (endsOn: string | null) => Promise<void>; onClose: () => void
}) {
  const [date, setDate] = useState(initial ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function save(value: string | null) {
    setBusy(true)
    try {
      await onSave(value)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Algo ha fallado')
      setBusy(false)
    }
  }
  return (
    <Sheet title={`Último día de «${name}»`} onClose={onClose}>
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); if (date && !busy) void save(date) }}>
        <p className="muted">Es opcional. Desde dos semanas antes, Comunidad enseña la despedida: lo que le falta a cada uno y los mejores bloques. La pared no se apaga sola ese día.</p>
        <label>Último día<input type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></label>
        {error && <p role="alert" className="error">{error}</p>}
        <div className="sheet-actions">
          <button type="submit" disabled={busy || !date}>Guardar</button>
          {initial && <button type="button" className="link" disabled={busy} onClick={() => void save(null)}>Quitar la fecha</button>}
        </div>
      </form>
    </Sheet>
  )
}
