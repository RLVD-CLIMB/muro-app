import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { acceptAppInvite, APP_INVITE_PATH, AppInviteError, appInviteInfo, DEAD_INVITE, dropAppInvite, keepAppInvite, keptAppInvite, type AppInvite } from '../data/appInvites.ts'
import { codeRequired } from '../data/profiles.ts'
import { useAuth } from './AuthProvider.tsx'
import { Loading } from './guards.tsx'
import { CodeToo, InviteCodeField } from './InviteCodeField.tsx'
import { googleName } from './JoinPage.tsx'
import { withReturn } from './LoginPage.tsx'

/** `/invitacion#<enlace>`: crear la cuenta con el enlace que mandó alguien, o entrar en su rocódromo si ya se tiene */
export function AppInvitePage() {
  const { session, profile, loading, refreshProfile } = useAuth()
  const navigate = useNavigate()
  const { hash } = useLocation()
  const fresh = /^#[0-9a-f]{64}$/.test(hash) ? hash.slice(1) : null
  const token = fresh ?? (hash ? null : keptAppInvite())
  /** Quién invita y a dónde: `undefined` mientras se mira; `null` si el enlace no vale */
  const [invite, setInvite] = useState<AppInvite | null | undefined>(undefined)
  const [typed, setTyped] = useState<string | null>(null)
  const [needsCode, setNeedsCode] = useState(true)
  const [code, setCode] = useState('')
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
    Promise.all([appInviteInfo(token), codeRequired()]).then(([found, needs]) => {
      setNeedsCode(needs)
      if (found === null) dropAppInvite()
      // Se queda lo leído aunque el enlace ya se haya borrado del móvil
      setInvite(found)
    }, (e: Error) => setError(e.message))
  }, [token])

  // Ya borrado del móvil, `token` pasa a nulo: lo que se sabía del enlace sigue mandando
  const dead = invite === null || (!token && !invite)
  if (loading || busy || (!dead && invite === undefined && !error)) return <Loading />

  async function accept(e: FormEvent) {
    e.preventDefault()
    if (!token) return
    setBusy(true)
    setError(null)
    try {
      await acceptAppInvite(token, name.trim(), code.trim())
      dropAppInvite()
      await refreshProfile()
      await navigate('/', { replace: true })
    } catch (err) {
      if (err instanceof AppInviteError) { dropAppInvite(); setInvite(null) }
      else setError((err as Error).message)
    }
    setBusy(false)
  }
  const home = <Link className="button ancho" to="/" onClick={dropAppInvite}>Ir a la app</Link>

  // El enlace se queda guardado: si luego crea la cuenta, entra invitado
  const look = <Link className="button secondary ancho" to="/">Ver la app sin cuenta</Link>

  if (profile && invite && !invite.site) {
    return (
      <main className="narrow">
        <h1>Ya tienes cuenta</h1>
        <p className="muted">Este enlace es para quien todavía no la tiene. Mándaselo sin gastarlo.</p>
        {home}
      </main>
    )
  }
  if (!invite) {
    return (
      <main className="narrow">
        <h1>Invitación a Spraywall</h1>
        {error ? <p role="alert" className="error">{error}</p> : <p role="alert">{DEAD_INVITE}</p>}
        {profile ? home : <Link className="button ancho" to="/login">Entrar</Link>}
        {!session && look}
      </main>
    )
  }
  return (
    <main className="narrow">
      <h1>{invite.from} te invita a {invite.site ?? 'Spraywall'}</h1>
      <p className="muted">{profile ? 'Con tu cuenta entras en sus paredes. El enlace vale para una persona.' : invite.site ? `Con una cuenta gratuita entras en las paredes de ${invite.site}. Sin cuenta puedes ver la app, pero no sus paredes privadas.` : 'Para crear bloques, apuntar los que haces y entrenar con tu gente.'}</p>
      {!profile && !session && needsCode && <CodeToo />}
      {error && <p role="alert" className="error">{error}</p>}
      {profile ? (
        <form onSubmit={accept}><button type="submit">Entrar en {invite.site}</button></form>
      ) : !session ? (
        <>
          <Link className="button ancho" to={`/login?crear&volver=${encodeURIComponent(APP_INVITE_PATH)}`}>Crear mi cuenta</Link>
          <Link className="button secondary ancho" to={withReturn('/login', APP_INVITE_PATH)}>Ya tengo cuenta</Link>
          {look}
        </>
      ) : (
        <form onSubmit={accept}>
          <label>Tu nombre<input autoComplete="given-name" required maxLength={40} value={name} onChange={(e) => setTyped(e.target.value)} /></label>
          {needsCode && <InviteCodeField value={code} onChange={setCode} />}
          <button type="submit" disabled={!name.trim()}>Crear mi cuenta</button>
        </form>
      )}
    </main>
  )
}
