import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { acceptInvite, dropInvite, INVITE_PATH, InviteError, keepInvite, keptInvite } from '../data/siteInvites.ts'
import { codeRequired } from '../data/profiles.ts'
import { useAuth } from './AuthProvider.tsx'
import { Loading } from './guards.tsx'
import { CodeToo, InviteCodeField } from './InviteCodeField.tsx'
import { googleName } from './JoinPage.tsx'
import { withReturn } from './LoginPage.tsx'

/** `/llevar-rocodromo#<enlace>`: aceptar llevar un rocódromo, con la cuenta que ya se tiene o con una nueva */
export function SiteInvitePage() {
  const { session, profile, loading, refreshProfile } = useAuth()
  const navigate = useNavigate()
  const { hash, state } = useLocation()
  const fresh = /^#[0-9a-f]{64}$/.test(hash) ? hash.slice(1) : null
  const token = fresh ?? (hash ? null : keptInvite())
  const [typed, setTyped] = useState<string | null>(null)
  const [needsCode, setNeedsCode] = useState(true)
  const [code, setCode] = useState<string>(state?.code ?? '')
  useEffect(() => { codeRequired().then(setNeedsCode, () => {}) }, [])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const name = typed ?? googleName(session)

  // Guardado, el enlace sale de la dirección: ni en el historial ni a la vista
  useEffect(() => {
    if (!fresh) return
    keepInvite(fresh)
    navigate(INVITE_PATH, { replace: true })
  }, [fresh, navigate])

  if (loading) return <Loading />

  async function accept(e: FormEvent) {
    e.preventDefault()
    if (!token || busy) return
    setBusy(true)
    setError(null)
    try {
      const { site, active } = await acceptInvite(token, profile ? undefined : name.trim(), profile ? '' : code.trim())
      dropInvite()
      await refreshProfile()
      navigate(active ? `/admin/paredes/${site}` : `/mi-rocodromo/${site}`, { replace: true })
    } catch (err) {
      if (err instanceof InviteError) dropInvite()
      setError((err as Error).message)
      setBusy(false)
    }
  }
  const home = <Link className="button secondary" to="/" onClick={dropInvite}>Ir a la app</Link>

  return (
    <main className="narrow">
      <h1>Vas a llevar un rocódromo</h1>
      {error && <p role="alert" className="error">{error}</p>}
      {!token ? (
        <>{!error && <p>El enlace no está completo. Ábrelo otra vez desde el mensaje o pide otro a quien te lo mandó.</p>}{home}</>
      ) : profile?.is_admin ? (
        <><p>Este enlace es para otra persona: tú ya gestionas todos los rocódromos. Mándaselo sin aceptarlo.</p>{home}</>
      ) : (
        <>
          <p className="muted">Te han invitado a gestionar un rocódromo en Spraywall: sus paredes, sus códigos y quién entra.</p>
          {!session ? (
            <>
              {needsCode && <CodeToo />}
              <Link className="button ancho" to={`/login?crear&volver=${encodeURIComponent(INVITE_PATH)}`}>Crear mi cuenta</Link>
              <Link className="button secondary ancho" to={withReturn('/login', INVITE_PATH)}>Ya tengo cuenta</Link>
            </>
          ) : (
            <form onSubmit={accept}>
              {profile ? <p>Quedará a nombre de <strong>{profile.display_name}</strong>.</p>
                : <label>Tu nombre<input autoComplete="given-name" required maxLength={40} value={name} onChange={(e) => setTyped(e.target.value)} /></label>}
              {!profile && needsCode && <InviteCodeField value={code} onChange={setCode} />}
              <button type="submit" disabled={busy || (!profile && !name.trim())}>Aceptar</button>
              <Link className="button secondary" to="/" onClick={dropInvite}>Ahora no</Link>
            </form>
          )}
        </>
      )}
    </main>
  )
}
