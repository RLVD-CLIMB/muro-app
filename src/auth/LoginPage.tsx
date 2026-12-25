import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { codeRequired, INVALID_CODE_MESSAGE, joinGroup, JoinError, NICKNAME_TAKEN, nicknameTaken, openAccount } from '../data/profiles.ts'
import { PrivacyNote } from './PrivacyNote.tsx'
import { INVITE_PATH } from '../data/siteInvites.ts'
import { acceptAppInvite, APP_INVITE_PATH, dropAppInvite, keptAppInvite } from '../data/appInvites.ts'
import { paidAccounts } from '../data/subscriptions.ts'
import { supabase } from '../data/supabase.ts'
import { useAuth } from './AuthProvider.tsx'
import { PasswordField } from './PasswordField.tsx'
import { PASSWORD_HINT, PASSWORD_RULES, passwordProblem, weakPasswordMessage } from './password.ts'
import { BLOCKED_MESSAGE, clearTries, loginBlocked, loginFailed, triesMessage } from './tries.ts'

type Mode = 'entrar' | 'crear' | 'olvido' | 'verificar'

export const MIN_PASSWORD = 8
const STEPS = ['Invitación', 'Tus datos', 'Contraseña']

/** Solo se permite volver a rutas internas de la app (evita redirecciones a otras webs). */
export function safeReturnPath(value: string | null): string {
  return value && /^\/(?![/\\\s])/.test(value) && !/\s/.test(value) ? value : '/'
}

/** Añade a `path` la ruta a la que volver después; la principal no hace falta decirla. */
export function withReturn(path: string, volver: string): string {
  return volver === '/' ? path : `${path}?volver=${encodeURIComponent(volver)}`
}

/** Vuelve a poner el código de una pared: quien viene del cartel no lleva invitación */
export const withWallCode = (volver: string) => volver.startsWith('/rocodromo?codigo=')

export function resetRedirectUrl(): string {
  return `${window.location.origin}${import.meta.env.BASE_URL.replace(/\/$/, '')}/restablecer`
}

export function LoginPage() {
  const [params] = useSearchParams()
  return (
    <main className="narrow">
      <AuthFlow volver={safeReturnPath(params.get('volver'))} initial={params.has('crear') ? 'crear' : 'entrar'} />
    </main>
  )
}

/** Entrar, crear cuenta, confirmar y recuperar: en su pantalla o, con `embedded`, dentro de una ventana (que ya tiene título) */
export function AuthFlow({ volver, initial, embedded = false, onHeading }: { volver: string; initial: 'entrar' | 'crear'; embedded?: boolean; onHeading?: (h: string) => void }) {
  const { session, profile, loading, refreshProfile } = useAuth()
  const navigate = useNavigate()

  /** Viene con un enlace (para la app o para llevar un rocódromo): el alta se completa allí */
  // Quien miró la app sin cuenta conserva su enlace
  const [kept] = useState(() => Boolean(keptAppInvite()))
  const appInvited = volver === APP_INVITE_PATH || (kept && volver !== INVITE_PATH)
  const invited = appInvited || volver === INVITE_PATH
  const wallCode = withWallCode(volver)
  const [needsCode, setNeedsCode] = useState(true)
  const first = (invited || wallCode) && !needsCode ? 2 : 1

  const [mode, setMode] = useState<Mode>(initial)
  const [reached, setStep] = useState(first)
  const step = Math.max(reached, first)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [lastName, setLastName] = useState('')
  const [nickname, setNickname] = useState('')
  const [otp, setOtp] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  useEffect(() => { codeRequired().then(setNeedsCode, () => {}) }, [])
  const [paid, setPaid] = useState(false)
  useEffect(() => { Promise.resolve().then(() => paidAccounts()).then((v) => setPaid(Boolean(v)), () => {}) }, [])
  // Con el cobro encendido queda un paso más, elegir la cuenta; a quien viene a llevar un rocódromo no se le pregunta
  const steps = 4 - first + (paid && volver !== INVITE_PATH ? 1 : 0)

  // Con sesión: a la pantalla de origen si ya es miembro, o a unirse si no
  useEffect(() => {
    if (loading || busy || !session) return
    // El código ya escrito viaja con quien va a llevar un rocódromo: allí es donde se gasta
    navigate(profile ? volver : appInvited ? APP_INVITE_PATH : invited ? volver : withReturn('/unirse', volver),
      { replace: true, state: !profile && volver === INVITE_PATH ? { code } : null })
  }, [loading, busy, session, profile, appInvited, invited, volver, code, navigate])

  function switchMode(m: Mode) {
    setMode(m)
    setStep(first)
    setError(null)
    setNotice(null)
  }

  async function signIn(e: FormEvent) {
    e.preventDefault()
    if (loginBlocked(email)) return setError(BLOCKED_MESSAGE)
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (error && (error.code === 'email_not_confirmed' || /not confirmed/i.test(error.message))) {
      // Cuenta creada pero sin confirmar: se manda otro código y se pide
      await supabase.auth.resend({ type: 'signup', email: email.trim() })
      switchMode('verificar')
      setNotice(`Tu email aún no está confirmado. Te hemos enviado un código a ${email.trim()}.`)
    } else if (error && (error.code === 'invalid_credentials' || /invalid login/i.test(error.message))) {
      const warning = triesMessage(loginFailed(email))
      setError(warning === BLOCKED_MESSAGE ? warning : ['Email o contraseña incorrectos', warning].filter(Boolean).join('. '))
    } else if (error) setError('No se pudo entrar. Inténtalo de nuevo.')
    else {
      clearTries(email)
      await refreshProfile()
    }
    setBusy(false)
  }

  /** Une al grupo con el código o, sin él, abre la cuenta gratuita, con el nombre del formulario (si se vino de «entrar» no los hay: lo hace /unirse) */
  async function finishJoin() {
    try {
      localStorage.setItem('alta-pasos', String(steps))
      const token = keptAppInvite()
      if (appInvited && token && name.trim()) {
        await acceptAppInvite(token, name.trim(), code.trim())
        dropAppInvite()
        await refreshProfile()
        await navigate(volver === APP_INVITE_PATH ? '/' : volver, { replace: true })
        return
      }
      const extra = { last_name: lastName.trim(), nickname: nickname.trim() }
      if (name.trim() && !invited) await (code.trim() ? joinGroup(code.trim(), name.trim(), extra) : openAccount(name.trim(), extra))
      await refreshProfile()
    } catch (err) {
      // Con un código que no vale la cuenta ya existe: el efecto de arriba la lleva a /unirse para meter otro
      if (!(err instanceof JoinError) || !err.message.startsWith(INVALID_CODE_MESSAGE)) {
        setError(err instanceof JoinError ? err.message : 'No se pudo crear la cuenta')
      }
      await refreshProfile()
    }
  }

  async function signUp(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const weak = passwordProblem(password)
    if (weak) return setError(`${weak} ${PASSWORD_HINT}`)
    setBusy(true)
    try {
      if (await nicknameTaken(nickname)) return setError(NICKNAME_TAKEN)
      // 1) Crear la cuenta (el código se comprueba al unirse: sin cuenta no se puede probar); Supabase manda un código al email y no da sesión hasta confirmarlo
      const { data, error } = await supabase.auth.signUp({ email: email.trim(), password, ...(invited && { options: { data: { given_name: name.trim() } } }) })
      if (error) {
        setError(weakPasswordMessage(error) ?? (/already|registered|exists/i.test(error.message)
          ? 'Ya existe una cuenta con ese email. Entra con tu contraseña.'
          : 'No se pudo crear la cuenta. Revisa el email y la contraseña.'))
        return
      }
      if (!data?.session) {
        switchMode('verificar')
        setNotice(`Te hemos enviado un código de verificación a ${email.trim()}. Escríbelo aquí. Si ya tenías cuenta, entra con tu contraseña.`)
        return
      }
      // 2) Unirse al grupo (gasta el código); si no vale, /unirse pide otro
      await finishJoin()
    } catch (err) {
      setError(err instanceof JoinError ? err.message : 'No se pudo crear la cuenta')
    } finally {
      setBusy(false)
    }
  }

  async function verify(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: otp.replace(/\s/g, ''), type: 'signup' })
    if (error) {
      setError('Código incorrecto o caducado. Pide otro. Si ya tenías cuenta, vuelve y entra con tu contraseña.')
      setBusy(false)
      return
    }
    await finishJoin()
    setBusy(false)
  }

  async function resend() {
    setError(null)
    const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim() })
    if (error) setError('No se pudo enviar el código. Espera un momento y vuelve a intentarlo.')
    else setNotice(`Te hemos enviado otro código a ${email.trim()}.`)
  }

  async function google() {
    setError(null)
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}${import.meta.env.BASE_URL}login${volver === '/' ? '' : `?volver=${encodeURIComponent(volver)}`}`,
        queryParams: { prompt: 'select_account' }, // en un móvil compartido, que pregunte con qué cuenta
      },
    })
    if (error) setError('No se pudo conectar con Google. Inténtalo de nuevo.')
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

  const heading = mode === 'crear' ? 'Crear cuenta' : mode === 'olvido' ? 'Recuperar contraseña' : mode === 'verificar' ? 'Confirma tu email' : 'Entrar'
  useEffect(() => { onHeading?.(heading) }, [heading, onHeading])
  return (
    <>
      {mode === 'crear' && (
        <div className="nav-top">
          <button type="button" className="back-nav" onClick={() => (step > first ? setStep(step - 1) : switchMode('entrar'))}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>{step > first ? 'Atrás' : 'Entrar'}
          </button>
        </div>
      )}
      {!embedded && <h1>{heading}</h1>}

      {mode === 'entrar' && (
        <form onSubmit={signIn}>
          <EmailField value={email} onChange={setEmail} />
          <PasswordField label="Contraseña" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          <button type="submit" disabled={busy}>Entrar</button>
          <GoogleButton onClick={google} />
          <button type="button" className="link" onClick={() => switchMode('olvido')}>¿Olvidaste tu contraseña?</button>
          <p className="muted">
            ¿Aún no tienes cuenta?{' '}
            <button type="button" className="link inline" onClick={() => switchMode('crear')}>Crear cuenta</button>
          </p>
        </form>
      )}

      {mode === 'crear' && (
        <>
          <div className="steps" aria-hidden="true">{Array.from({ length: steps }, (_, i) => <i key={i} className={i <= step - first ? 'on' : ''} />)}</div>
          <p className="muted">Paso {step - first + 1} de {steps} · {STEPS[step - 1]}</p>
          {step === 1 && (
            <form className="pasos" onSubmit={(e) => { e.preventDefault(); setStep(2) }}>
              <label>
                Código de invitación
                <input className="code-in" inputMode="numeric" autoComplete="off" pattern="[0-9 ]{6,7}" maxLength={7} placeholder="000 000" required value={code}
                  onChange={(e) => setCode(e.target.value)} />
              </label>
              <p className="muted">Te lo da quien administra la app. Sirve para una persona.{wallCode && ' No es el de la pared, que ya está guardado.'}{invited && ' No viene en el enlace.'}</p>
              <button type="submit">Siguiente</button>
              {needsCode ? <p className="muted">Estamos terminando la app: de momento solo se entra con código, también con Google.</p> : (
                <>
                  <button type="button" className="secondary" onClick={() => { setCode(''); setStep(2) }}>No tengo código</button>
                  <p className="muted">{paid ? 'Sin código la cuenta es gratuita: apuntas lo que haces' : 'Sin código entras con la Básica: apuntas lo que haces, creas bloques'} y entras en paredes privadas con el código de su cartel.</p>
                </>
              )}
              <GoogleButton onClick={google} />
              <PrivacyNote />
            </form>
          )}
          {step === 2 && (
            <form className="pasos" onSubmit={(e) => { e.preventDefault(); setStep(3) }}>
              <label>
                Tu nombre
                <input autoComplete="given-name" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
              </label>
              {!invited && (
                <>
                  <label>
                    <span>Apellido <span className="opt">(opcional)</span></span>
                    <input autoComplete="family-name" maxLength={40} value={lastName} onChange={(e) => setLastName(e.target.value)} />
                  </label>
                  <label>
                    <span>Nombre de usuario <span className="opt">(opcional)</span></span>
                    <input autoComplete="nickname" maxLength={40} placeholder="Así te verán los demás" value={nickname} onChange={(e) => setNickname(e.target.value)} />
                  </label>
                </>
              )}
              <EmailField value={email} onChange={setEmail} />
              <button type="submit">Siguiente</button>
              {invited && first === 2 && <><GoogleButton onClick={google} /><PrivacyNote /></>}
            </form>
          )}
          {step === 3 && (
            <form className="pasos" onSubmit={signUp}>
              <PasswordField label="Contraseña" autoComplete="new-password" required minLength={MIN_PASSWORD} value={password} onChange={(e) => setPassword(e.target.value)} />
              <ul className="reqs" aria-live="polite">
                {PASSWORD_RULES.map(([label, ok]) => <li key={label} className={ok(password) ? 'ok' : ''}>{label}</li>)}
              </ul>
              <button type="submit" disabled={busy || passwordProblem(password) !== null}>Crear mi cuenta</button>
            </form>
          )}
        </>
      )}

      {mode === 'verificar' && (
        <form onSubmit={verify}>
          <label>
            Código del email
            <input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,10}" maxLength={10} required
              value={otp} onChange={(e) => setOtp(e.target.value)} />
          </label>
          <button type="submit" disabled={busy}>Confirmar</button>
          <button type="button" className="link" onClick={resend}>Enviarme otro código</button>
          <button type="button" className="link" onClick={() => switchMode('entrar')}>Volver</button>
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
    </>
  )
}

function GoogleButton({ onClick }: { onClick: () => void }) {
  return (
    <>
      <div className="or" role="separator"><span>o</span></div>
      <button type="button" className="secondary google" onClick={onClick}>
        <svg viewBox="0 0 48 48" aria-hidden="true">
          <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
          <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
          <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
          <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
        </svg>
        Continuar con Google
      </button>
    </>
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
