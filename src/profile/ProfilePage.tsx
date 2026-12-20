import { BackLink } from '../ui/BackLink.tsx'
import { TabBar } from '../ui/TabBar.tsx'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { PasswordField } from '../auth/PasswordField.tsx'
import { PASSWORD_HINT, passwordProblem, weakPasswordMessage } from '../auth/password.ts'
import { listMyAscents, type MyAscent } from '../data/ascents.ts'
import { updateNames } from '../data/profiles.ts'
import { supabase } from '../data/supabase.ts'
import { listBadgeDefs } from '../data/badges.ts'
import { listClimbs, listMySets, savePreferences } from '../data/community.ts'
import { siteWalls } from '../data/currentSite.ts'
import { listGradePoints } from '../data/gradePoints.ts'
import { listSites } from '../data/sites.ts'
import { getPlans } from '../data/subscriptions.ts'
import { listPublishedWalls } from '../data/wallsApi.ts'
import { gradeLabel } from '../lib/grades.ts'
import { type GradePoints } from '../lib/league.ts'
import { planSummary, type Plan } from '../lib/plans.ts'
import { gradeCounts, level } from '../lib/progress.ts'
import { Badges } from './Badges.tsx'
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

const ICONS = {
  user: <><circle cx="12" cy="8" r="4" /><path d="M4.5 20c1-4 4-6 7.5-6s6.5 2 7.5 6" /></>,
  type: <><path d="M3 18l5-12 5 12M4.8 14h6.4M14 18l3.5-8 3.5 8M15.2 15.5h4.6" /></>,
  sound: <><path d="M4 9h4l5-4v14l-5-4H4zM16.5 9a4 4 0 0 1 0 6" /></>,
  card: <><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 8h6M9 12h6M9 16h4" /></>,
  lock: <><rect x="5" y="10.5" width="14" height="10" rx="2" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></>,
  shield: <><path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" /></>,
  exit: <><path d="M14 4H6v16h8M10 12h11M17.5 8.5 21 12l-3.5 3.5" /></>,
  list: <><path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" /></>,
  chart: <><path d="M4 4v16h16M7.5 15l4-4.5 3 2.5 4.5-6" /></>,
}
type IconName = keyof typeof ICONS
const Ico = ({ name, className = 'ico' }: { name: IconName; className?: string }) => (
  <span className={className}><svg viewBox="0 0 24 24" aria-hidden="true">{ICONS[name]}</svg></span>
)

/** Un apartado plegado del perfil, para que no esté todo a la vista. */
function Group({ icon, title, sub, val, children }: { icon: IconName; title: string; sub?: string; val?: number; children: ReactNode }) {
  return (
    <details className="group">
      <summary><Ico name={icon} /><span className="txt">{title}{sub && <small>{sub}</small>}</span>{val !== undefined && <span className="val">{val}</span>}</summary>
      {children}
    </details>
  )
}

/** Mis ascensiones y lo que sale de ellas: nivel, puesto, reinados, grados e insignias */
function useMyAscents(userId: string | undefined) {
  const [rows, setRows] = useState<MyAscent[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [extra, setExtra] = useState<{ defs: BadgeDef[]; group: GroupClimb[]; sets: number; mine: GroupClimb[]; points: GradePoints; walls: Set<string>; site: string | null } | null>(null)

  useEffect(() => {
    if (!userId) return
    let alive = true
    const since = new Date(Date.now() - 90 * 86_400_000).toISOString().slice(0, 10)
    // Si algo falla, se calcula con lo que haya
    Promise.all([
      listBadgeDefs().catch(() => []), listClimbs({ from: since }).catch(() => []), listMySets(userId).catch(() => []),
      listClimbs({ userId }).catch(() => []), listGradePoints().catch(() => ({})),
      listPublishedWalls().catch(() => []), listSites().catch(() => []),
    ]).then(([defs, group, sets, mine, points, published, sites]) => {
      if (!alive) return
      const here = siteWalls(published)
      setExtra({ defs, group, sets: sets.length, mine, points, walls: new Set(here.map((w) => w.id)), site: sites.find((x) => x.id === here[0]?.site_id)?.name ?? null })
    })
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

  const today = new Date().toLocaleDateString('sv-SE')
  const here = extra ? extra.group.filter((c) => !extra.walls.size || !c.versionId || extra.walls.has(c.versionId)) : []
  const grades = rows ? gradeCounts(rows) : []
  const kings = userId ? kingCount(here, userId, today) : 0
  const list = rows && extra
    ? badges(extra.defs.length ? extra.defs : DEFAULT_BADGES, { climbs: extra.mine, stars5: new Set(rows.filter((r) => r.stars === 5).map((r) => r.problemId)).size, kings, sets: extra.sets, points: extra.points })
    : null
  const first = rows?.map((r) => r.climbedOn).sort()[0]
  const now = rows ? level(rows, today).current : null

  return {
    rows,
    failed,
    site: extra?.site ?? null,
    since: first ? new Date(`${first}T12:00:00`).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }) : null,
    level: now === null ? '–' : gradeLabel(Math.round(now)),
    top: grades[0] ? gradeLabel(grades[0].grade) : '–',
    blocks: grades.reduce((t, g) => t + g.count, 0),
    badges: list,
  }
}

/** Perfil: información (email, nombre y contraseña), mis ascensiones y cerrar sesión. */
export function ProfilePage() {
  const { profile, refreshProfile, signOut } = useAuth()
  const navigate = useNavigate()
  const mine = useMyAscents(profile?.id)
  const muted = useAppMuted()
  const vibration = useVibration()
  const back = (useLocation().state as { from?: string } | null)?.from ?? '/'
  const [hidden, setHidden] = useState(Boolean(profile?.hide_ranking))
  const [plans, setPlans] = useState<Plan[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const userId = profile?.id
  useEffect(() => {
    if (userId) getPlans(userId).then(setPlans, () => {})
  }, [userId])

  if (!profile) return null

  function toggleRanking() {
    setError(null)
    setHidden(!hidden)
    savePreferences(profile!.id, { hide_ranking: !hidden }).then(refreshProfile)
      .catch(() => { setHidden(hidden); setError('No se pudo guardar') })
  }

  async function leave() {
    await signOut()
    navigate('/', { replace: true })
  }

  const empty = mine.rows?.length === 0

  return (
    <main className="narrow profile">
      <BackLink to={back} label={back === '/' ? 'Muro' : 'Volver'} />
      <div className="me-head">
        <h1>{profile.display_name}</h1>
        {mine.since && <p className="muted">Escalando aquí desde {mine.since}</p>}
      </div>
      <Link className="menu-link mi-roco" to="/rocodromo">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-6.5-6.1-6.5-11a6.5 6.5 0 0 1 13 0c0 4.9-6.5 11-6.5 11Zm0-8.6a2.4 2.4 0 1 0 0-4.8 2.4 2.4 0 0 0 0 4.8Z" /></svg>
        <span><small>Mi rocódromo</small><strong>{mine.site ?? 'Elegir'}</strong></span>
        <span className="cambiar">Cambiar</span>
      </Link>

      {!mine.rows && !mine.failed && <p className="muted" aria-busy="true">Cargando…</p>}
      {mine.failed && <p role="alert" className="error">No se pudieron cargar tus ascensiones</p>}
      {empty && (
        <div className="empty">
          <h2>Tu primera ascensión</h2>
          <p>Cuando hagas tu primer bloque verás aquí tu nivel, tus grados y tus insignias.</p>
          <Link className="button" to="/">Ir al muro</Link>
        </div>
      )}
      {mine.rows && mine.rows.length > 0 && (
        <>
          <dl className="tiles stats">
            <div><dt>Tu nivel</dt><dd>{mine.level}</dd></div>
            <div><dt>Grado máximo</dt><dd>{mine.top}</dd></div>
            <div><dt>Bloques</dt><dd>{mine.blocks}</dd></div>
          </dl>
          <section aria-label="Mi progreso"><Progress ascents={mine.rows} part="main" /></section>
        </>
      )}
      {mine.badges && <Badges list={mine.badges} />}

      {mine.rows && mine.rows.length > 0 && (
        <>
          <h2 className="grupo-titulo">Mi escalada</h2>
          <div className="menu">
            <Group icon="list" title="Mis ascensiones" val={mine.rows.length}><AscentTable rows={mine.rows} /></Group>
            <Group icon="chart" title="Mi progreso en detalle"><Progress ascents={mine.rows} part="detail" /></Group>
          </div>
        </>
      )}

      <h2 className="grupo-titulo">Ajustes</h2>
      <div className="menu">
        <Group icon="user" title="Cuenta y contraseña" sub="Nombre, email, contraseña">
          <AccessInfo />
          <NamesForm key={profile.id} userId={profile.id} profile={profile} onSaved={refreshProfile} />
          <PasswordForm onChanged={refreshProfile} />
        </Group>
        <Group icon="type" title="Tamaño de la letra">
          <SizeSlider />
        </Group>
        <Group icon="sound" title="Sonido y vibración">
          <div className="hide-row">
            <span>Sonido</span>
            <button type="button" role="switch" className="switch" aria-checked={!muted} aria-label="Sonido" onClick={() => setAppMuted(!muted)} />
          </div>
          <div className="hide-row">
            <span>Vibración</span>
            <button type="button" role="switch" className="switch" aria-checked={vibration} aria-label="Vibración" onClick={() => setVibration(!vibration)} />
          </div>
        </Group>
        <PushToggle />
        <Group icon="card" title="Tu suscripción" sub={plans ? planSummary(plans) : undefined}>
          <p><strong>{plans ? planSummary(plans) : '…'}</strong></p>
          <p className="muted">De momento no se cobra nada. La gestiona quien administra la app.</p>
        </Group>
        <div className="hide-row ranking-row">
          <span className="ico" aria-hidden="true">🏆</span>
          <span>Salir en el ranking<small className="muted">Si lo apagas, tus bloques no cuentan en Comunidad</small></span>
          <button type="button" role="switch" className="switch" aria-checked={!hidden} aria-label="Salir en el ranking" onClick={toggleRanking} />
        </div>
        <Group icon="lock" title="Privacidad del entreno">
          <LevelPicker />
          <TrainingConsent />
        </Group>
        {profile.is_admin && <Link className="menu-link" to="/admin"><Ico name="shield" className="ico acc" /><span className="txt">Administración</span><b className="chev" aria-hidden="true">›</b></Link>}
        <section aria-label="Cuenta">
          <button type="button" className="menu-link danger" onClick={leave}><Ico name="exit" /><span className="txt">Cerrar sesión</span></button>
        </section>
      </div>
      {error && <p role="alert" className="error">{error}</p>}
      <TabBar />
    </main>
  )
}
