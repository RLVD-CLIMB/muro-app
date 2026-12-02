import { TabBar } from '../ui/TabBar.tsx'
import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { checkInviteCode, INVALID_CODE_MESSAGE, joinGroup, JoinError } from '../data/profiles.ts'
import { supabase } from '../data/supabase.ts'
import { useAuth } from './AuthProvider.tsx'

type Mode = 'entrar' | 'crear' | 'olvido'

export const MIN_PASSWORD = 8

/** Solo se permite volver a rutas internas de la app (evita redirecciones a otras webs). */
export function safeReturnPath(value: string | null): string {
  return value && /^\/(?![/\\\s])/.test(value) && !/\s/.test(value) ? value : '/'
}

/** Añade a `path` la ruta a la que volver después; la principal no hace falta decirla. */
export function withReturn(path: string, volver: string): string {
  return volver === '/' ? path : `${path}?volver=${encodeURIComponent(volver)}`
}

export function resetRedirectUrl(): string {
  return `${window.location.origin}${import.meta.env.BASE_URL.replace(/\/$/, '')}/restablecer`
}

export function LoginPage() {
  const { session, profile, loading, refreshProfile } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const volver = safeReturnPath(params.get('volver'))

  const [mode, setMode] = useState<Mode>('entrar')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  // Con sesión: a la pantalla de origen si ya es miembro, o a unirse si no
  useEffect(() => {
    if (loading || busy || !session) return
    navigate(profile ? volver : withReturn('/unirse', volver), { replace: true })
  }, [loading, busy, session, profile, volver, navigate])

  function switchMode(m: Mode) {
    setMode(m)
    setError(null)
    setNotice(null)
  }

  async function signIn(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (error) setError('Email o contraseña incorrectos')
    else await refreshProfile()
    setBusy(false)
  }

  async function signUp(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      // 1) Comprobar el código antes de crear la cuenta
      if (!(await checkInviteCode(code.trim()))) {
        setError(INVALID_CODE_MESSAGE)
        return
      }
      // 2) Crear la cuenta (no se envía email de confirmación)
      const { error } = await supabase.auth.signUp({ email: email.trim(), password })
      if (error) {
        setError(/already|registered|exists/i.test(error.message)
          ? 'Ya existe una cuenta con ese email. Entra con tu contraseña.'
          : 'No se pudo crear la cuenta. Revisa el email y la contraseña.')
        return
      }
      // 3) Unirse al grupo (gasta el código)
      await joinGroup(code.trim(), name.trim())
      await refreshProfile()
    } catch (err) {
      // Si el código se gastó entre la comprobación y el alta, la cuenta ya existe:
      // el efecto de arriba la lleva a /unirse para meter otro código
      if (!(err instanceof JoinError) || err.message !== INVALID_CODE_MESSAGE) {
        setError(err instanceof JoinError ? err.message : 'No se pudo crear la cuenta')
      }
      await refreshProfile()
    } finally {
      setBusy(false)
    }
  }

  async function forgot(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: resetRedirectUrl() })
    setBusy(false)
    if (error) setError('No se pudo enviar el email. Espera un momento y vuelve a intentarlo.')
    else setNotice('Si existe una cuenta con ese email, te hemos enviado un enlace para crear una contraseña nueva.')
  }

  const resetEnabled = import.meta.env.VITE_PASSWORD_RESET_ENABLED === 'true'

  return (
    <main className="narrow">
      <h1>{mode === 'crear' ? 'Crear cuenta' : mode === 'olvido' ? 'Recuperar contraseña' : 'Entrar'}</h1>

      {mode === 'entrar' && (
        <form onSubmit={signIn}>
          <EmailField value={email} onChange={setEmail} />
          <label>
            Contraseña
            <input type="password" autoComplete="current-password" required value={password}
              onChange={(e) => setPassword(e.target.value)} />
          </label>
          <button type="submit" disabled={busy}>Entrar</button>
          <button type="button" className="link" onClick={() => switchMode('olvido')}>¿Olvidaste tu contraseña?</button>
          <p className="muted">
            ¿Aún no tienes cuenta?{' '}
            <button type="button" className="link inline" onClick={() => switchMode('crear')}>Crear cuenta</button>
          </p>
        </form>
      )}

      {mode === 'crear' && (
        <form onSubmit={signUp}>
          <label>
            Código de invitación
            <input inputMode="numeric" autoComplete="off" pattern="[0-9 ]{6,7}" maxLength={7} required value={code}
              onChange={(e) => setCode(e.target.value)} />
          </label>
          <label>
            Tu nombre
            <input autoComplete="nickname" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <EmailField value={email} onChange={setEmail} />
          <label>
            Contraseña
            <input type="password" autoComplete="new-password" required minLength={MIN_PASSWORD} value={password}
              onChange={(e) => setPassword(e.target.value)} />
          </label>
          <button type="submit" disabled={busy}>Crear mi cuenta</button>
          <p className="muted">El código te lo da quien administra el muro. Cada código sirve para una persona.</p>
          <button type="button" className="link" onClick={() => switchMode('entrar')}>Ya tengo cuenta</button>
        </form>
      )}

      {mode === 'olvido' && (resetEnabled ? (
        <form onSubmit={forgot}>
          <EmailField value={email} onChange={setEmail} />
          <button type="submit" disabled={busy}>Enviarme el enlace</button>
          <button type="button" className="link" onClick={() => switchMode('entrar')}>Volver</button>
        </form>
      ) : (
        <div>
          <p>Pide al admin del muro que te ayude a restablecer tu contraseña.</p>
          <button type="button" className="link" onClick={() => switchMode('entrar')}>Volver</button>
        </div>
      ))}

      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert" className="error">{error}</p>}
      <TabBar />
    </main>
  )
}

function EmailField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label>
      Email
      <input type="email" autoComplete="email" required value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}
