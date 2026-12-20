import { TabBar } from '../ui/TabBar.tsx'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { supabase } from '../data/supabase.ts'
import { useAuth } from './AuthProvider.tsx'
import { MIN_PASSWORD } from './LoginPage.tsx'
import { PASSWORD_HINT, passwordProblem, weakPasswordMessage } from './password.ts'
import { clearTries } from './tries.ts'

/**
 * Página del enlace de "¿Olvidaste tu contraseña?". Usa token_hash, así funciona
 * aunque el enlace se abra en un navegador distinto al de la app.
 * Sin token_hash sirve además para cambiar la contraseña provisional que pone el admin.
 */
export function ResetPasswordPage() {
  const [params] = useSearchParams()
  const tokenHash = params.get('token_hash')
  const [state, setState] = useState<'verificando' | 'listo' | 'invalido' | 'hecho'>(tokenHash ? 'verificando' : 'invalido')
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // El enlace solo vale una vez: no repetir la verificación (React la lanzaría dos veces en desarrollo)
  const verified = useRef(false)
  const { session, profile, loading, refreshProfile, signOut } = useAuth()
  const navigate = useNavigate()
  // Se recuerda: al guardar, el perfil deja de pedir el cambio antes de que salgamos de la pantalla
  const [forced, setForced] = useState(false)
  if (!forced && !tokenHash && profile?.must_change_password) setForced(true)
  const view = forced && state !== 'hecho' ? 'listo' : !tokenHash && loading ? 'verificando' : state

  useEffect(() => {
    if (verified.current) return
    if (!tokenHash) return
    verified.current = true
    supabase.auth.verifyOtp({ token_hash: tokenHash, type: 'recovery' }).then(({ error }) => {
      setState(error ? 'invalido' : 'listo')
    })
  }, [tokenHash])

  async function save(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (password !== repeat) {
      setError('Las contraseñas no coinciden')
      return
    }
    const weak = passwordProblem(password)
    if (weak) {
      setError(`${weak} ${PASSWORD_HINT}`)
      return
    }
    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password })
    if (error) {
      setBusy(false)
      setError(weakPasswordMessage(error) ?? (forced
        ? 'No se pudo guardar. Usa una distinta de la provisional; si sigue fallando, cierra sesión y vuelve a entrar.'
        : 'No se pudo guardar la contraseña. Prueba con otra o pide un enlace nuevo.'))
      return
    }
    // Contraseña nueva: el bloqueo al entrar ya no tiene sentido
    if (session?.user.email) clearTries(session.user.email)
    if (forced) {
      await refreshProfile()
      navigate('/', { replace: true })
    } else {
      setBusy(false)
      setState('hecho')
    }
  }

  return (
    <main className="narrow">
      <h1>Contraseña nueva</h1>
      {view === 'verificando' && <p className="muted" aria-busy="true">Comprobando el enlace…</p>}
      {view === 'invalido' && (
        <>
          <p role="alert" className="error">El enlace no es válido o ha caducado. Pide otro desde "¿Olvidaste tu contraseña?".</p>
          <Link to="/login">Ir a entrar</Link>
        </>
      )}
      {view === 'listo' && (
        <form onSubmit={save}>
          <label>
            Contraseña nueva
            <input type="password" autoComplete="new-password" required minLength={MIN_PASSWORD} value={password}
              onChange={(e) => setPassword(e.target.value)} />
          </label>
          <label>
            Repite la contraseña
            <input type="password" autoComplete="new-password" required minLength={MIN_PASSWORD} value={repeat}
              onChange={(e) => setRepeat(e.target.value)} />
          </label>
          <button type="submit" disabled={busy}>Guardar contraseña</button>
          {error && <p role="alert" className="error">{error}</p>}
        </form>
      )}
      {view === 'hecho' && (
        <>
          <p>Contraseña cambiada</p>
          <p className="muted">Ya puedes entrar con ella, también desde la app instalada en el móvil.</p>
          <Link to="/">Ir al muro</Link>
        </>
      )}
      {forced
        ? <button type="button" className="link" onClick={() => { void signOut().then(() => navigate('/', { replace: true })) }}>Cerrar sesión</button>
        : <TabBar />}
    </main>
  )
}
