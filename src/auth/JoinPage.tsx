import { TabBar } from '../ui/TabBar.tsx'
import { useState, type FormEvent } from 'react'
import { joinGroup, JoinError } from '../data/profiles.ts'
import { useAuth } from './AuthProvider.tsx'

export function JoinPage() {
  const { refreshProfile, signOut } = useAuth()
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await joinGroup(code.trim(), name.trim())
      await refreshProfile() // al tener perfil, las rutas llevan a la principal
    } catch (err) {
      setError(err instanceof JoinError ? err.message : 'No se pudo unir al grupo')
      setBusy(false)
    }
  }

  return (
    <main className="narrow">
      <h1>Unirse al grupo</h1>
      <form onSubmit={submit}>
        <label>
          Código de invitación
          <input inputMode="numeric" autoComplete="off" pattern="[0-9 ]{6,7}" maxLength={7} required value={code}
            onChange={(e) => setCode(e.target.value)} />
        </label>
        <label>
          Tu nombre
          <input autoComplete="nickname" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <button type="submit" disabled={busy}>Unirme</button>
      </form>
      <p className="muted">Ya tienes cuenta, pero falta unirte al grupo. Pide un código (6 cifras) a quien administra el muro.</p>
      {error && <p role="alert" className="error">{error}</p>}
      <button type="button" className="link" onClick={signOut}>Usar otro email</button>
      <TabBar />
    </main>
  )
}
