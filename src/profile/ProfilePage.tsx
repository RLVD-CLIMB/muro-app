import { ProfileButton } from '../ui/ProfileButton.tsx'
import { TabBar } from '../ui/TabBar.tsx'
import { useEffect, useState, type FormEvent, type PointerEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { PasswordField } from '../auth/PasswordField.tsx'
import { PASSWORD_HINT, passwordProblem, weakPasswordMessage } from '../auth/password.ts'
import { listMyAscents, type MyAscent } from '../data/ascents.ts'
import { updateNames } from '../data/profiles.ts'
import { supabase } from '../data/supabase.ts'
import { listBadgeDefs } from '../data/badges.ts'
import { listClimbs, listMySets } from '../data/community.ts'
import { badges, DEFAULT_BADGES, type BadgeDef } from '../lib/badges.ts'
import { kingCount, type GroupClimb } from '../lib/community.ts'
import { AscentTable } from './AscentTable.tsx'
import { Progress } from './Progress.tsx'
import { TrainingConsent } from '../training/Consent.tsx'
import { LevelPicker } from '../training/Level.tsx'
import { setAppMuted, setVibration, useAppMuted, useVibration } from '../lib/sound.ts'
import { PushToggle } from './PushToggle.tsx'
import { SizeSlider } from './SizeSlider.tsx'

const MAX_NAME = 40

type NamesProfile = { display_name: string; first_name?: string | null; last_name?: string | null; nickname?: string | null }

function NamesForm({ userId, profile, onSaved }: { userId: string; profile: NamesProfile; onSaved: () => Promise<void> }) {
  const [names, setNames] = useState({
    first_name: profile.first_name ?? (profile.nickname ? '' : profile.display_name),
    last_name: profile.last_name ?? '',
    nickname: profile.nickname ?? '',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const set = (key: keyof typeof names) => (e: React.ChangeEvent<HTMLInputElement>) => setNames({ ...names, [key]: e.target.value })

  async function save(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setNotice(null)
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
      setNames(clean)
      setNotice('Nombres guardados')
    } catch {
      setError('No se pudieron guardar los nombres')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-label="Nombre">
      <form onSubmit={save} className="profile-form">
        <label>
          Nombre
          <input type="text" autoComplete="given-name" value={names.first_name} onChange={set('first_name')} />
        </label>
        <label>
          Apellido
          <input type="text" autoComplete="family-name" value={names.last_name} onChange={set('last_name')} />
        </label>
        <label>
          Nombre de usuario
          <input type="text" autoComplete="nickname" value={names.nickname} onChange={set('nickname')} />
        </label>
        <p className="muted">Se enseña el nombre de usuario y, si no hay, el nombre. Uno de los dos tiene que estar siempre.</p>
        <button type="submit" disabled={busy}>Guardar nombres</button>
        {error && <p role="alert" className="error">{error}</p>}
        {notice && <p role="status">{notice}</p>}
      </form>
    </section>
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
    // Quita la obligación de cambiarla, si la había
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

/** Con qué email y de qué manera entra esta persona */
function AccessInfo() {
  const { session } = useAuth()
  const providers = (session?.user.app_metadata?.providers as string[] | undefined) ?? ['email']
  const ways = providers.map((p) => (p === 'google' ? 'Google' : 'email y contraseña')).join(' y ')
  return (
    <section aria-label="Acceso">
      <p>Email: <strong>{session?.user.email}</strong></p>
      <p className="muted">Entras con {ways}.</p>
    </section>
  )
}

/** Un apartado plegado del perfil, para que no esté todo a la vista. */
function Group({ title, open, children }: { title: string; open?: boolean; children: ReactNode }) {
  return (
    <details className="group" open={open}>
      <summary>{title}</summary>
      {children}
    </details>
  )
}

/** Mis ascensiones: el progreso y las insignias de arriba, y las filas de la lista de abajo */
function useMyAscents(userId: string | undefined) {
  const [rows, setRows] = useState<MyAscent[] | null>(null)
  const [failed, setFailed] = useState(false)
  // Lo que hace falta para las insignias además de las ascensiones: las del administrador, ser rey y los bloques creados
  const [extra, setExtra] = useState<{ defs: BadgeDef[]; kings: number; sets: number; mine: GroupClimb[] }>({ defs: [], kings: 0, sets: 0, mine: [] })

  useEffect(() => {
    if (!userId) return
    let alive = true
    const today = new Date().toISOString().slice(0, 10)
    const since = new Date(Date.now() - 90 * 86_400_000).toISOString().slice(0, 10)
    // Si algo falla, las insignias se calculan con lo que haya
    Promise.all([listBadgeDefs().catch(() => []), listClimbs({ from: since }).catch(() => []), listMySets(userId).catch(() => []), listClimbs({ userId }).catch(() => [])])
      .then(([defs, group, sets, mine]) => { if (alive) setExtra({ defs, kings: kingCount(group, userId, today), sets: sets.length, mine }) })
    return () => { alive = false }
  }, [userId])

  useEffect(() => {
    if (!userId) return
    let alive = true
    listMyAscents(userId)
      .then((r) => { if (alive) setRows(r) })
      .catch(() => { if (alive) setFailed(true) })
    return () => { alive = false }
  }, [userId])

  const status = (
    <>
      {!rows && !failed && <p className="muted" aria-busy="true">Cargando…</p>}
      {failed && <p role="alert" className="error">No se pudieron cargar tus ascensiones</p>}
    </>
  )

  return {
    top: (
      <>
        <section aria-label="Mi progreso">
          {status}
          {rows && <Progress ascents={rows} part="main" />}
        </section>
        {rows && (
          <section aria-label="Insignias">
            <h3>Insignias</h3>
            <ul className="medals" onPointerDown={dragScroll}>
              {badges(extra.defs.length ? extra.defs : DEFAULT_BADGES, { climbs: extra.mine, stars5: new Set(rows.filter((r) => r.stars === 5).map((r) => r.problemId)).size, kings: extra.kings, sets: extra.sets }).map((b) => (
                <li key={b.id} className={b.earned ? '' : 'off'}>
                  <span aria-hidden="true">{b.icon}</span>
                  <small>{b.label}<span className="sr-only">{b.earned ? ' (conseguida)' : ' (sin conseguir)'}</span></small>
                </li>
              ))}
            </ul>
          </section>
        )}
      </>
    ),
    rows: (
      <>
        <Group title={rows?.length ? `Mis ascensiones (${rows.length})` : 'Mis ascensiones'}>
          {status}
          {rows?.length === 0 && <p className="muted">Aún no has apuntado ninguna ascensión</p>}
          {rows && rows.length > 0 && <AscentTable rows={rows} />}
        </Group>
        {rows && rows.length > 0 && <Group title="Mi progreso en detalle"><Progress ascents={rows} part="detail" /></Group>}
      </>
    ),
  }
}

/** Arrastrar con el ratón desplaza la fila (con el dedo ya lo hace el navegador): al soltar sigue con inercia y se asienta en una insignia. */
function dragScroll(e: PointerEvent<HTMLElement>) {
  if (e.pointerType !== 'mouse' || e.button !== 0) return
  const el = e.currentTarget
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  let last = { x: e.clientX, t: performance.now() }
  let v = 0 // px/ms, hacia la derecha del contenido
  el.classList.add('dragging')
  const move = (m: globalThis.PointerEvent) => {
    const now = performance.now()
    const dt = Math.max(1, now - last.t)
    v = 0.8 * v + 0.2 * ((last.x - m.clientX) / dt) // media móvil: ignora un pico suelto
    el.scrollLeft += last.x - m.clientX
    last = { x: m.clientX, t: now }
  }
  const settle = () => {
    const first = el.firstElementChild as HTMLElement | null
    const stops = [...el.children].map((c) => (c as HTMLElement).offsetLeft - (first?.offsetLeft ?? 0))
    const to = stops.reduce((best, x) => (Math.abs(x - el.scrollLeft) < Math.abs(best - el.scrollLeft) ? x : best), 0)
    el.scrollTo({ left: Math.min(to, el.scrollWidth - el.clientWidth), behavior: reduced ? 'auto' : 'smooth' })
    setTimeout(() => el.classList.remove('dragging'), reduced ? 0 : 350)
  }
  const glide = (prev: number) => {
    const now = performance.now()
    const dt = Math.min(32, now - prev)
    const before = el.scrollLeft
    el.scrollLeft += v * dt
    v *= Math.pow(0.95, dt / 16) // rozamiento tipo iOS
    if (Math.abs(v) > 0.05 && el.scrollLeft !== before) requestAnimationFrame(() => glide(now))
    else settle()
  }
  const up = () => {
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', up)
    window.removeEventListener('pointercancel', up)
    if (reduced || performance.now() - last.t > 80) v = 0 // soltó parado: sin lanzamiento
    glide(performance.now())
  }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
  window.addEventListener('pointercancel', up)
}

/** Perfil: información (email, nombre y contraseña), mis ascensiones y cerrar sesión. */
export function ProfilePage() {
  const { profile, refreshProfile, signOut } = useAuth()
  const navigate = useNavigate()
  const mine = useMyAscents(profile?.id)
  const muted = useAppMuted()
  const vibration = useVibration()

  if (!profile) return null

  async function leave() {
    await signOut()
    navigate('/', { replace: true })
  }

  return (
    <main className="narrow profile">
      <div className="me-head">
        <h1>{profile.display_name}</h1>
      </div>
      <ProfileButton open />
      {profile.must_change_password && (
        <p role="alert" className="error">
          Estás usando una contraseña provisional. Cámbiala para seguir usando la app.
        </p>
      )}
      {mine.top}
      <div className="menu">
        {mine.rows}
        <Group title="Información del perfil" open={profile.must_change_password}>
          <AccessInfo />
          <NamesForm key={profile.id} userId={profile.id} profile={profile} onSaved={refreshProfile} />
          <PasswordForm onChanged={refreshProfile} />
          <LevelPicker />
          <TrainingConsent />
        </Group>
        <Group title="Tamaño de la app">
          <SizeSlider />
        </Group>
        <Group title="Vibración y sonido">
          <div className="hide-row">
            <span>Sonido. El del entreno se puede cambiar aparte, con el botón de la sesión.</span>
            <button type="button" role="switch" className="switch" aria-checked={!muted} aria-label="Sonido" onClick={() => setAppMuted(!muted)} />
          </div>
          <div className="hide-row">
            <span>Vibración</span>
            <button type="button" role="switch" className="switch" aria-checked={vibration} aria-label="Vibración" onClick={() => setVibration(!vibration)} />
          </div>
        </Group>
        <PushToggle />
        {profile.is_admin && <Link className="menu-link" to="/admin">Administración<span aria-hidden="true">›</span></Link>}
      </div>
      <section aria-label="Cuenta">
        <button type="button" className="link" onClick={leave}>Cerrar sesión</button>
      </section>
      <TabBar />
    </main>
  )
}
