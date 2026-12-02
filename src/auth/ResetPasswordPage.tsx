import { TabBar } from '../ui/TabBar.tsx'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { supabase } from '../data/supabase.ts'
import { MIN_PASSWORD } from './LoginPage.tsx'
import { PASSWORD_HINT, passwordProblem, weakPasswordMessage } from './password.ts'

/**
 * Página del enlace de "¿Olvidaste tu contraseña?". Usa token_hash, así funciona
 * aunque el enlace se abra en un navegador distinto al de la app.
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
    setBusy(false)
    if (error) setError(weakPasswordMessage(error) ?? 'No se pudo guardar la contraseña. Prueba con otra o pide un enlace nuevo.')
    else setState('hecho')
  }

  return (
    <main className="narrow">
      <h1>Contraseña nueva</h1>
      {state === 'verificando' && <p className="muted" aria-busy="true">Comprobando el enlace…</p>}
      {state === 'invalido' && (
        <>
          <p role="alert" className="error">El enlace no es válido o ha caducado. Pide otro desde "¿Olvidaste tu contraseña?".</p>
          <Link to="/login">Ir a entrar</Link>
        </>
      )}
      {state === 'listo' && (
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
      {state === 'hecho' && (
        <>
          <p>Contraseña cambiada</p>
          <p className="muted">Ya puedes entrar con ella, también desde la app instalada en el móvil.</p>
          <Link to="/">Ir al muro</Link>
        </>
      )}
      <TabBar />
    </main>
  )
}
