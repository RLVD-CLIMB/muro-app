import { useRef, useState } from 'react'
import { codeFromPhoto } from './qr.ts'

/** El código de una pared, escrito o con una foto del QR de su cartel. Si `onCode` falla, enseña su mensaje. */
export function WallCodeForm({ initial = '', onCode }: { initial?: string; onCode: (code: string) => Promise<void> | void }) {
  const [code, setCode] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const camera = useRef<HTMLInputElement>(null)

  async function send(value: string) {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await onCode(value)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Algo ha fallado')
    } finally {
      setBusy(false)
    }
  }

  async function scan(file: File) {
    setError(null)
    const found = await codeFromPhoto(file).catch(() => null)
    if (!found) return setError('No se lee el QR en la foto. Acércate, que salga entero, o escribe el código.')
    setCode(found)
    await send(found)
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); void send(code) }}>
      <label htmlFor="wall-code">Código de la pared</label>
      <div className="pw">
        <input id="wall-code" inputMode="numeric" autoComplete="off" required maxLength={7} pattern="[0-9]{6}" placeholder="6 cifras"
          value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} />
        <button type="button" className="pw-eye" aria-label="Hacer una foto al QR" onClick={() => camera.current?.click()}>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4ZM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z" /></svg>
        </button>
      </div>
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden aria-label="Foto del QR"
        onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void scan(file) }} />
      <p className="muted">Está en el cartel de la pared. Toca la cámara y haz una foto a su QR.</p>
      {error && <p role="alert" className="error">{error}</p>}
      <div className="sheet-actions"><button type="submit" disabled={busy || code.length < 6}>Entrar</button></div>
    </form>
  )
}
