import { BackLink } from '../ui/BackLink.tsx'
import { Guide } from '../ui/Guide.tsx'
import { TabBar } from '../ui/TabBar.tsx'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { useBasic } from '../auth/useBasic.ts'
import { listMyAscents, type MyAscent } from '../data/ascents.ts'
import { listBadgeDefs } from '../data/badges.ts'
import { listClimbs, listMySets, savePreferences } from '../data/community.ts'
import { siteWalls } from '../data/currentSite.ts'
import { listGradePoints } from '../data/gradePoints.ts'
import { restartGuide } from '../data/guide.ts'
import { asksManager, setAsksManager } from '../data/siteRequests.ts'
import { listSites } from '../data/sites.ts'
import { listPublishedWalls } from '../data/wallsApi.ts'
import { gradeLabel } from '../lib/grades.ts'
import { type GradePoints } from '../lib/league.ts'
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
import { MySiteRow } from '../sites/MySiteRow.tsx'
import { SiteIcon } from '../ui/SiteIcon.tsx'
import { codeRequired } from '../data/profiles.ts'
import { InviteSheet } from './InviteSheet.tsx'

const ICONS = {
  user: <><circle cx="12" cy="8" r="4" /><path d="M4.5 20c1-4 4-6 7.5-6s6.5 2 7.5 6" /></>,
  type: <><path d="M3 18l5-12 5 12M4.8 14h6.4M14 18l3.5-8 3.5 8M15.2 15.5h4.6" /></>,
  sound: <><path d="M4 9h4l5-4v14l-5-4H4zM16.5 9a4 4 0 0 1 0 6" /></>,
  lock: <><rect x="5" y="10.5" width="14" height="10" rx="2" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></>,
  shield: <><path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" /></>,
  exit: <><path d="M14 4H6v16h8M10 12h11M17.5 8.5 21 12l-3.5 3.5" /></>,
  list: <><path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" /></>,
  help: <path d="M9 9a3 3 0 1 1 4.5 2.6c-1 .6-1.5 1.2-1.5 2.4M12 17.5h.01M12 21.5a9.5 9.5 0 1 0 0-19 9.5 9.5 0 0 0 0 19Z" />,
  chart: <><path d="M4 4v16h16M7.5 15l4-4.5 3 2.5 4.5-6" /></>,
}
type IconName = keyof typeof ICONS
const Ico = ({ name, className = 'ico' }: { name: IconName; className?: string }) => (
  <span className={className}><svg viewBox="0 0 24 24" aria-hidden="true">{ICONS[name]}</svg></span>
)

/** Solo el administrador principal: si quien pide un rocódromo dice si lo lleva. Apagado, los lleva todos él. */
function AskManager({ onError }: { onError: (message: string | null) => void }) {
  const [on, setOn] = useState<boolean | null>(null)
  useEffect(() => { asksManager().then(setOn, () => {}) }, [])
  if (on === null) return null
  async function toggle() {
    onError(null)
    setOn(!on)
    try { await setAsksManager(!on) } catch (e) { setOn(on); onError((e as Error).message) }
  }
  return (
    <div className="hide-row ranking-row dos">
      <span className="ico acc"><SiteIcon /></span>
      <span>Preguntar «¿Lo llevas tú?»<small className="muted">{on ? 'Quien pide un rocódromo lo dice' : 'Ahora los llevas todos tú'}</small></span>
      <button type="button" role="switch" className="switch" aria-checked={on} aria-label="Preguntar «¿Lo llevas tú?»" onClick={toggle} />
    </div>
  )
}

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

/** Perfil: mis ascensiones, ajustes y cerrar sesión. La cuenta va en `/perfil/cuenta`. */
export function ProfilePage() {
  const { profile, refreshProfile, signOut } = useAuth()
  const navigate = useNavigate()
  const mine = useMyAscents(profile?.id)
  const muted = useAppMuted()
  const vibration = useVibration()
  const back = (useLocation().state as { from?: string } | null)?.from ?? '/'
  const basic = useBasic()
  const [hidden, setHidden] = useState(Boolean(profile?.hide_ranking))
  const [rankInfo, setRankInfo] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** Cuántas veces se ha pedido ver la guía otra vez: cada una la abre de nuevo */
  const [again, setAgain] = useState(0)
  const [inviting, setInviting] = useState(false)
  // Invitar puede el principal siempre; el resto, solo cuando no hace falta código para registrarse
  const [open, setOpen] = useState(false)
  const owner = Boolean(profile?.is_owner)
  useEffect(() => { if (!owner) Promise.resolve().then(() => codeRequired()).then((v) => setOpen(v === false), () => {}) }, [owner])

  if (!profile) return null

  function toggleRanking() {
    setError(null)
    setHidden(!hidden)
    savePreferences(profile!.id, { hide_ranking: !hidden }).then(refreshProfile)
      .catch(() => { setHidden(hidden); setError('No se pudo guardar') })
  }

  async function repeatGuide() {
    setError(null)
    try {
      await restartGuide(profile!.id)
      await refreshProfile()
      setAgain(again + 1)
    } catch {
      setError('No se pudo guardar')
    }
  }

  async function leave() {
    await signOut()
    navigate('/', { replace: true })
  }

  const empty = mine.rows?.length === 0

  return (
    <main className="narrow profile">
      <div className="nav-top">
        <BackLink to={back} label={back === '/' ? 'Muro' : 'Volver'} />
        {(owner || open) && (
          <button type="button" className="icon-btn invitar-btn" aria-label="Invitar a la app" onClick={() => setInviting(true)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3.5M8 7l4-4 4 4M7 11H5.5v9.5h13V11H17" /></svg>
          </button>
        )}
      </div>
      {inviting && <InviteSheet onClose={() => setInviting(false)} />}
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
        <div className="empty" data-guia="progreso">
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
          <section aria-label="Mi progreso" data-guia="progreso"><Progress ascents={mine.rows} part="main" /></section>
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
        <Link className="menu-link" to="/perfil/cuenta"><Ico name="user" /><span className="txt">Mi cuenta<small>Datos, contraseña y suscripción</small></span><b className="chev" aria-hidden="true">›</b></Link>
        <button type="button" className="menu-link" data-guia="otra-vez" onClick={repeatGuide}><Ico name="help" /><span className="txt">Ver la guía otra vez<small>Las explicaciones de cada pantalla</small></span><b className="chev" aria-hidden="true">›</b></button>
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
        <div className="hide-row ranking-row">
          <span className="ico" aria-hidden="true">🏆</span>
          <span>Salir en el ranking{!basic && <small className="muted">Hace falta la Básica</small>}{rankInfo && <small className="muted" id="ranking-info">Si lo apagas, tus bloques no cuentan en Comunidad</small>}</span>
          <button type="button" className="info-btn" aria-label="Qué es salir en el ranking" aria-expanded={rankInfo} aria-controls={rankInfo ? 'ranking-info' : undefined} onClick={() => setRankInfo(!rankInfo)}>ⓘ</button>
          <button type="button" role="switch" className="switch" aria-checked={basic && !hidden} disabled={!basic} aria-label="Salir en el ranking" onClick={toggleRanking} />
        </div>
        <Group icon="lock" title="Privacidad del entreno">
          <LevelPicker />
          <TrainingConsent />
        </Group>
        {profile.is_admin && <Link className="menu-link" to="/admin"><Ico name="shield" className="ico acc" /><span className="txt">Administración</span><b className="chev" aria-hidden="true">›</b></Link>}
        {profile.is_owner && <AskManager onError={setError} />}
        {!profile.is_admin && <MySiteRow userId={profile.id} />}
        <section aria-label="Cuenta">
          <button type="button" className="menu-link danger" onClick={leave}><Ico name="exit" /><span className="txt">Cerrar sesión</span></button>
        </section>
      </div>
      {error && <p role="alert" className="error">{error}</p>}
      <Guide key={again} screen="perfil" />
      <TabBar />
    </main>
  )
}
