import { useState, type FormEvent } from 'react'
import { Sheet } from '../ui/Sheet.tsx'

/** Cambiar un nombre: el de una pared, un sitio o un grupo */
export function NameSheet({ title, initial, onSave, onClose }: {
  title: string; initial: string; onSave: (name: string) => Promise<void>; onClose: () => void
}) {
  const [name, setName] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim() || busy) return
    setBusy(true)
    try {
      await onSave(name.trim())
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Algo ha fallado')
      setBusy(false)
    }
  }
  return (
    <Sheet title={title} onClose={onClose}>
      <form onSubmit={submit}>
        <label>Nombre<input required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></label>
        {error && <p role="alert" className="error">{error}</p>}
        <div className="sheet-actions">
          <button type="submit" disabled={busy}>Guardar</button>
          <button type="button" className="link" onClick={onClose}>Cancelar</button>
        </div>
      </form>
    </Sheet>
  )
}
