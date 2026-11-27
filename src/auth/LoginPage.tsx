import { useState, type FormEvent } from 'react'
import { supabase } from '../data/supabase.ts'

export function LoginPage() {
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [step, setStep] = useState<'email' | 'code'>('email')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function sendCode(e: FormEvent) {
    e.preventDefault()
    const clean = email.trim()
    if (!clean) return
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.signInWithOtp({ email: clean, options: { shouldCreateUser: true } })
    setBusy(false)
    if (error) {
      setError('No se pudo enviar el código. Espera un momento y vuelve a intentarlo.')
      return
    }
    setStep('code')
  }

  async function verify(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' })
    setBusy(false)
    if (error) setError('Código incorrecto o caducado. Revisa el email o pide otro.')
    // Si va bien, AuthProvider recibe la sesión y las rutas llevan a la pantalla que toque
  }

  return (
    <main className="narrow">
      <h1>Entrar</h1>
      {step === 'email' ? (
        <form onSubmit={sendCode}>
          <label>
            Email
            <input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <button type="submit" disabled={busy}>Enviarme código</button>
          <p className="muted">Te mandamos un código al email. Sin contraseñas.</p>
        </form>
      ) : (
        <form onSubmit={verify}>
          <p>Hemos enviado un código a <strong>{email.trim()}</strong>.</p>
          <label>
            Código del email
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6,8}"
              maxLength={8}
              required
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            />
          </label>
          <button type="submit" disabled={busy}>Entrar</button>
          <button type="button" className="link" onClick={() => { setStep('email'); setCode(''); setError(null) }}>
            Cambiar email
          </button>
        </form>
      )}
      {error && <p role="alert" className="error">{error}</p>}
    </main>
  )
}
