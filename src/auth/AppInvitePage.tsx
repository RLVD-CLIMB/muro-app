import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { acceptAppInvite, APP_INVITE_PATH, appInviteFrom, AppInviteError, DEAD_INVITE, dropAppInvite, keepAppInvite, keptAppInvite } from '../data/appInvites.ts'
import { useAuth } from './AuthProvider.tsx'
import { Loading } from './guards.tsx'
import { googleName } from './JoinPage.tsx'
import { withReturn } from './LoginPage.tsx'

/** `/invitacion#<enlace>`: crear la cuenta con el enlace que mandó alguien */
export function AppInvitePage() {
  const { session, profile, loading, refreshProfile } = useAuth()
  const navigate = useNavigate()
  const { hash } = useLocation()
  const fresh = /^#[0-9a-f]{64}$/.test(hash) ? hash.slice(1) : null
  const token = fresh ?? (hash ? null : keptAppInvite())
  /** Quién invita: `undefined` mientras se mira; `null` si el enlace no vale */
  const [from, setFrom] = useState<string | null | undefined>(undefined)
  const [typed, setTyped] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const name = typed ?? googleName(session)

  // Guardado, el enlace sale de la dirección: ni en el historial ni a la vista
  useEffect(() => {
    if (!fresh) return
    keepAppInvite(fresh)
    navigate(APP_INVITE_PATH, { replace: true })
  }, [fresh, navigate])

  useEffect(() => {
    if (!token) return
    appInviteFrom(token).then((who) => {
      if (who === null) dropAppInvite()
      // Se queda el nombre aunque el enlace ya se haya borrado del móvil
      setFrom(who)
    }, (e: Error) => setError(e.message))
  }, [token])

  // Ya borrado del móvil, `token` pasa a nulo: lo que se sabía del enlace sigue mandando
  const dead = from === null || (!token && !from)
  if (loading || busy || (!profile && !dead && from === undefined && !error)) return <Loading />

  async function accept(e: FormEvent) {
    e.preventDefault()
    if (!token) return
    setBusy(true)
    setError(null)
    try {
      await acceptAppInvite(token, name.trim())
      dropAppInvite()
      await refreshProfile()
      await navigate('/', { replace: true })
    } catch (err) {
      if (err instanceof AppInviteError) { dropAppInvite(); setFrom(null) }
      else setError((err as Error).message)
    }
    setBusy(false)
  }
  const home = <Link className="button ancho" to="/" onClick={dropAppInvite}>Ir a la app</Link>

  // El enlace se queda guardado: si luego crea la cuenta, entra invitado
  const look = <Link className="button secondary ancho" to="/">Ver la app sin cuenta</Link>

  if (profile) {
    return (
      <main className="narrow">
        <h1>Ya tienes cuenta</h1>
        <p className="muted">Este enlace es para quien todavía no la tiene. Mándaselo sin gastarlo.</p>
        {home}
      </main>
    )
  }
  if (dead || !from) {
    return (
      <main className="narrow">
        <h1>Invitación a Spraywall</h1>
        {error ? <p role="alert" className="error">{error}</p> : <p role="alert">{DEAD_INVITE}</p>}
        <Link className="button ancho" to="/login">Entrar</Link>
        {!session && look}
      </main>
    )
  }
  return (
    <main className="narrow">
      <h1>{from} te invita a Spraywall</h1>
      <p className="muted">Para crear bloques, apuntar los que haces y entrenar con tu gente.</p>
      {error && <p role="alert" className="error">{error}</p>}
      {!session ? (
        <>
          <Link className="button ancho" to={`/login?crear&volver=${encodeURIComponent(APP_INVITE_PATH)}`}>Crear mi cuenta</Link>
          <Link className="button secondary ancho" to={withReturn('/login', APP_INVITE_PATH)}>Ya tengo cuenta</Link>
          {look}
        </>
      ) : (
        <form onSubmit={accept}>
          <label>Tu nombre<input autoComplete="given-name" required maxLength={40} value={name} onChange={(e) => setTyped(e.target.value)} /></label>
          <button type="submit" disabled={!name.trim()}>Crear mi cuenta</button>
        </form>
      )}
    </main>
  )
}
