import type { Session } from '@supabase/supabase-js'
import { TabBar } from '../ui/TabBar.tsx'
import { useEffect, useState, type FormEvent } from 'react'
import { codeRequired, joinGroup, openAccount, JoinError } from '../data/profiles.ts'
import { useAuth } from './AuthProvider.tsx'
import { PrivacyNote } from './PrivacyNote.tsx'

/** El nombre que ya trae la cuenta: el de Google, o el que se escribió al crearla con una invitación */
export function googleName(session: Session | null): string {
  const meta = session?.user.user_metadata ?? {}
  const raw = [meta.given_name, meta.name, meta.full_name].find((v) => typeof v === 'string' && v.trim())
  return typeof raw === 'string' ? raw.trim().slice(0, 40) : ''
}

export function JoinPage() {
  const { session, refreshProfile, signOut } = useAuth()
  const [code, setCode] = useState('')
  // Con Google, el nombre ya viene en la cuenta; se puede cambiar
  const [name, setName] = useState(() => googleName(session))
  const [lastName, setLastName] = useState('')
  const [nickname, setNickname] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [needsCode, setNeedsCode] = useState(true)
  useEffect(() => { codeRequired().then(setNeedsCode, () => {}) }, [])

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const extra = { last_name: lastName.trim(), nickname: nickname.trim() }
      if (code.trim()) await joinGroup(code.trim(), name.trim(), extra)
      else await openAccount(name.trim(), extra)
      await refreshProfile() // al tener perfil, las rutas llevan a la principal
    } catch (err) {
      setError(err instanceof JoinError ? err.message : 'No se pudo completar el alta')
      setBusy(false)
    }
  }

  return (
    <main className="narrow">
      <h1>Unirse al grupo</h1>
      <form onSubmit={submit}>
        <label>
          Código de invitación
          <input inputMode="numeric" autoComplete="off" pattern="[0-9 ]{6,7}" maxLength={7} required={needsCode} placeholder={needsCode ? '000 000' : 'Si te han dado uno'} value={code}
            onChange={(e) => setCode(e.target.value)} />
        </label>
        <label>
          Tu nombre
          <input autoComplete="given-name" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          Apellido
          <input autoComplete="family-name" maxLength={40} value={lastName} onChange={(e) => setLastName(e.target.value)} />
        </label>
        <label>
          Nombre de usuario
          <input autoComplete="nickname" maxLength={40} value={nickname} onChange={(e) => setNickname(e.target.value)} />
        </label>
        <button type="submit" disabled={busy}>{needsCode || code.trim() ? 'Unirme' : 'Entrar sin código'}</button>
      </form>
      <p className="muted">{needsCode ? 'Estamos terminando la app: de momento solo se entra con código (6 cifras). Te lo da quien administra el muro.'
        : 'Ya tienes cuenta. Con el código del grupo (6 cifras) entras en sus paredes; sin él, la cuenta es gratuita: muros públicos.'}</p>
      {error && <p role="alert" className="error">{error}</p>}
      <PrivacyNote />
      <button type="button" className="link" onClick={signOut}>Usar otro email</button>
      <TabBar />
    </main>
  )
}
