import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { PasswordField } from '../auth/PasswordField.tsx'
import { PASSWORD_HINT, passwordProblem, weakPasswordMessage } from '../auth/password.ts'
import { usePaid } from '../auth/usePaid.ts'
import { deleteMyAccount, updateNames } from '../data/profiles.ts'
import { supabase } from '../data/supabase.ts'
import { getPlans } from '../data/subscriptions.ts'
import { PLANS, planSummary, type Plan } from '../lib/plans.ts'
import { shortDay } from '../lib/today.ts'
import { BackLink } from '../ui/BackLink.tsx'
import { Sheet } from '../ui/Sheet.tsx'
import { TabBar } from '../ui/TabBar.tsx'

const MAX_NAME = 40

type NamesProfile = { display_name: string; first_name?: string | null; last_name?: string | null; nickname?: string | null }

function NamesForm({ only, userId, profile, onSaved, onDone }: { only: 'name' | 'nick'; userId: string; profile: NamesProfile; onSaved: () => Promise<void>; onDone: () => void }) {
  const [names, setNames] = useState({
    first_name: profile.first_name ?? (profile.nickname ? '' : profile.display_name),
    last_name: profile.last_name ?? '',
    nickname: profile.nickname ?? '',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = (key: keyof typeof names) => (e: React.ChangeEvent<HTMLInputElement>) => setNames({ ...names, [key]: e.target.value })

  async function save(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const clean = { first_name: names.first_name.trim(), last_name: names.last_name.trim(), nickname: names.nickname.trim() }
    if (!clean.first_name && !clean.nickname) {
      setError('Pon el nombre o el nombre de usuario')
      return
    }
    if (Object.values(clean).some((v) => v.length > MAX_NAME)) {
      setError(`Cada campo tiene como mucho ${MAX_NAME} letras`)
      return
    }
    setBusy(true)
    try {
      await updateNames(userId, clean)
      await onSaved()
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron guardar los nombres')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={save} className="profile-form">
      {only === 'name' ? (
        <>
          <label>
            Nombre
            <input type="text" autoComplete="given-name" value={names.first_name} onChange={set('first_name')} />
          </label>
          <label>
            Apellido
            <input type="text" autoComplete="family-name" value={names.last_name} onChange={set('last_name')} />
          </label>
        </>
      ) : (
        <label>
          Nombre de usuario
          <input type="text" autoComplete="nickname" value={names.nickname} onChange={set('nickname')} />
        </label>
      )}
      <p className="muted">Se enseña el nombre de usuario y, si no hay, el nombre. Uno de los dos tiene que estar siempre.</p>
      {error && <p role="alert" className="error">{error}</p>}
      <div className="sheet-actions"><button type="submit" disabled={busy}>Guardar</button></div>
    </form>
  )
}

function PasswordForm({ onChanged }: { onChanged: () => Promise<void> }) {
  const { session } = useAuth()
  const email = session?.user.email
  // Quien entra solo con Google no tiene contraseña que confirmar
  const providers = session?.user.app_metadata?.providers as string[] | undefined
  const hasPassword = !providers || providers.includes('email')
  const [current, setCurrent] = useState('')
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  async function save(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setNotice(null)
    if (password !== repeat) {
      setError('Las contraseñas no coinciden')
      return
    }
    const weak = passwordProblem(password)
    if (weak) {
      setError(`${weak} ${PASSWORD_HINT}`)
      return
    }
    if (hasPassword && email) {
      if (!current) {
        setError('Escribe tu contraseña actual')
        return
      }
      setBusy(true)
      const { error: wrong } = await supabase.auth.signInWithPassword({ email, password: current })
      if (wrong) {
        setBusy(false)
        setError('La contraseña actual no es correcta')
        return
      }
    }
    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (error) {
      setError(weakPasswordMessage(error) ?? 'No se pudo cambiar la contraseña. Prueba con otra.')
      return
    }
    setCurrent('')
    setPassword('')
    setRepeat('')
    setNotice('Contraseña cambiada')
    // El perfil se relee por si el cambio quitó algo pendiente
    await onChanged()
  }

  return (
    <section aria-label="Contraseña">
      <form onSubmit={save} className="profile-form">
        {hasPassword
          ? <PasswordField label="Contraseña actual" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
          : <p className="muted">Tu cuenta no tiene contraseña. Si quieres, pon una para entrar también con tu email.</p>}
        <PasswordField label="Contraseña nueva" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <PasswordField label="Repite la contraseña" autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} />
        <p className="muted">{PASSWORD_HINT}</p>
        <button type="submit" disabled={busy}>Cambiar contraseña</button>
        {error && <p role="alert" className="error">{error}</p>}
        {notice && <p role="status">{notice}</p>}
      </form>
    </section>
  )
}

const CONFIRM = 'BORRAR'

function DeleteForm({ userId, coach, onCancel }: { userId: string; coach: boolean; onCancel: () => void }) {
  const { signOut } = useAuth()
  const navigate = useNavigate()
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function erase(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await deleteMyAccount(userId)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo borrar la cuenta')
      setBusy(false)
      return
    }
    await signOut()
    navigate('/', { replace: true })
  }

  return (
    <form onSubmit={erase} className="profile-form">
      <p>Se borra para siempre, con tus ascensiones, carpetas, borradores, entrenos y mensajes. No se puede deshacer.</p>
      <p className="muted">Tus bloques publicados se quedan en el muro, a nombre de «Escalador anónimo».{coach && ' Tus clientes pierden los planes que les has hecho.'}</p>
      <label>
        Escribe {CONFIRM} para confirmar
        <input type="text" autoComplete="off" autoCapitalize="characters" value={typed} onChange={(e) => setTyped(e.target.value)} />
      </label>
      {error && <p role="alert" className="error">{error}</p>}
      <div className="sheet-actions">
        <button type="submit" className="danger-full" disabled={busy || typed.trim().toUpperCase() !== CONFIRM}>Borrar mi cuenta</button>
        <button type="button" className="link" disabled={busy} onClick={onCancel}>Cancelar</button>
      </div>
    </form>
  )
}

function Row({ label, value, danger, onClick }: { label: string; value?: string; danger?: boolean; onClick?: () => void }) {
  return (
    <li>
      {onClick
        ? <button type="button" className={danger ? 'rowlink danger' : 'rowlink'} onClick={onClick}><span className="txt">{label}</span><span className="val">{value}</span></button>
        : <span className="rowlink noarrow"><span className="txt">{label}</span><span className="val">{value}</span></span>}
    </li>
  )
}

/** Qué incluye cada plan; con las cuentas de pago activadas, los que faltan se piden aquí */
function PlanSheet({ plans, paid, onDone }: { plans: readonly Plan[]; paid: ReturnType<typeof usePaid>; onDone: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function run(action: Promise<void>) {
    setBusy(true)
    setError(null)
    try { await action } catch (e) { setError((e as Error).message) }
    setBusy(false)
  }
  return (
    <>
      <p className="sub">{paid ? 'Elige el que te falte: le llega a quien administra la app, que te lo activa.' : 'De momento no se cobra nada. La gestiona quien administra la app: si te falta algo, pídeselo.'}</p>
      <ul className="incluye">
        <li><strong>Cuenta gratuita</strong><small>Entrar en las paredes con su código y apuntar</small></li>
        {PLANS.map((x) => {
          const on = plans.includes(x.id), since = paid?.asked.get(x.id)
          return (
            <li key={x.id} className={on ? undefined : 'no'}>
              <strong>{x.name}</strong>{!on && <span className="sr-only"> (no incluida)</span>}<small>{x.hint}</small>
              {paid && !on && (since ? <span className="pedido"><span role="status">Pedido el {shortDay(since)}</span><button type="button" className="link" disabled={busy} aria-label={`Quitar: ${x.name}`} onClick={() => void run(paid.drop(x.id))}>Quitar</button></span>
                : <button type="button" className="link" disabled={busy} aria-label={`Quiero este plan: ${x.name}`} onClick={() => void run(paid.want(x.id))}>Quiero este plan</button>)}
            </li>
          )
        })}
      </ul>
      {error && <p role="alert" className="error">{error}</p>}
      <div className="sheet-actions"><button type="button" className={paid ? 'secondary' : undefined} onClick={onDone}>Listo</button></div>
    </>
  )
}

const TITLES = { name: 'Nombre', nick: 'Nombre de usuario', password: 'Cambiar contraseña', plan: 'Tu suscripción', erase: '¿Borrar tu cuenta?' }

/** `/perfil/cuenta`: el plan arriba y cada dato en su fila; al tocarla sale solo ese campo. */
export function AccountPage() {
  const { profile, session, refreshProfile } = useAuth()
  const paid = usePaid()
  const [sheet, setSheet] = useState<keyof typeof TITLES | null>(null)
  const [plans, setPlans] = useState<Plan[] | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const userId = profile?.id
  useEffect(() => {
    if (userId) getPlans(userId).then(setPlans, () => {})
  }, [userId])

  if (!profile) return null
  const providers = (session?.user.app_metadata?.providers as string[] | undefined) ?? ['email']
  // A un administrador no le falta ninguno; y sin saber cuáles tiene, no se le ofrece pedirlos
  const canAsk = plans && !profile.is_admin ? paid : null
  const ways = providers.map((p) => (p === 'google' ? 'Google' : 'email y contraseña')).join(' y ')
  const p: NamesProfile = profile
  const fullName = [p.first_name ?? (p.nickname ? '' : p.display_name), p.last_name].filter(Boolean).join(' ')
  const open = (s: keyof typeof TITLES) => { setNotice(null); setSheet(s) }
  const names = (only: 'name' | 'nick') => (
    <NamesForm only={only} userId={profile.id} profile={profile} onSaved={refreshProfile} onDone={() => { setSheet(null); setNotice('Guardado') }} />
  )

  return (
    <main className="narrow">
      <div className="nav-top"><BackLink to="/perfil" label="Perfil" /></div>
      <h1>Mi cuenta</h1>
      <button type="button" className="plan-card" onClick={() => open('plan')}>
        <small>Tu suscripción</small>
        <strong>{plans ? planSummary(plans) : '…'}</strong>
        <small>{canAsk ? 'Ver qué incluye y pedir otro ›' : paid ? 'Ver qué incluye ›' : 'Ahora no se cobra nada · Ver qué incluye ›'}</small>
      </button>
      {notice && <p role="status">{notice}</p>}
      <h2 className="grupo-titulo">Tus datos</h2>
      <ul className="grupo">
        <Row label="Nombre" value={fullName} onClick={() => open('name')} />
        <Row label="Usuario" value={p.nickname ?? ''} onClick={() => open('nick')} />
      </ul>
      <h2 className="grupo-titulo">Acceso</h2>
      <ul className="grupo">
        <Row label="Email" value={session?.user.email} />
        <Row label="Contraseña" value={providers.includes('email') ? '••••••••' : 'Sin poner'} onClick={() => open('password')} />
      </ul>
      <p className="muted">Entras con {ways}.</p>
      {/* Un administrador no puede: antes tiene que dejar de serlo */}
      {!profile.is_admin && <ul className="grupo"><Row danger label="Borrar mi cuenta" onClick={() => open('erase')} /></ul>}

      {sheet && (
        <Sheet title={TITLES[sheet]} onClose={() => setSheet(null)}>
          {sheet === 'name' && names('name')}
          {sheet === 'nick' && names('nick')}
          {sheet === 'password' && <PasswordForm onChanged={refreshProfile} />}
          {sheet === 'erase' && <DeleteForm userId={profile.id} coach={Boolean(profile.is_coach)} onCancel={() => setSheet(null)} />}
          {sheet === 'plan' && (
            <PlanSheet plans={plans ?? []} paid={canAsk} onDone={() => setSheet(null)} />
          )}
        </Sheet>
      )}
      <TabBar />
    </main>
  )
}
