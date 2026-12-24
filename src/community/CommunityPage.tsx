import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { useBasic } from '../auth/useBasic.ts'
import { listClimbs, listMySets, savePreferences, type Challenges } from '../data/community.ts'
import { siteWalls } from '../data/currentSite.ts'
import { listGradePoints } from '../data/gradePoints.ts'
import { listPublishedWalls } from '../data/wallsApi.ts'
import { periodRange, ranking, type GroupClimb } from '../lib/community.ts'
import { daysLeft, daysLeftText, isLeaving } from '../lib/farewell.ts'
import { FONT_GRADES, gradeLabel } from '../lib/grades.ts'
import { initials } from '../lib/initials.ts'
import { league, pointsFor, type GradePoints, type LeagueRow } from '../lib/league.ts'
import { Guide } from '../ui/Guide.tsx'
import { ProfileButton } from '../ui/ProfileButton.tsx'
import { Sheet } from '../ui/Sheet.tsx'
import { TabBar } from '../ui/TabBar.tsx'
import { ChallengeSet } from './Challenges.tsx'
import { Activity, Kings } from './CommunityExtras.tsx'
import { monthLabel } from './month.ts'

const todayLocal = () => new Date().toLocaleDateString('sv-SE')
const shiftMonth = (m: string, by: number) => {
  const n = Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1 + by
  return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}`
}
const daysBefore = (today: string, days: number) => new Date(Date.parse(today) - days * 86_400_000).toISOString().slice(0, 10)
const blocks = (n: number) => `${n} ${n === 1 ? 'bloque' : 'bloques'}`

/** Los tres primeros, el primero en el centro y más alto, como un podio */
function Podium({ rows }: { rows: LeagueRow[] }) {
  return (
    <div className="podium compact" aria-hidden="true">
      {[1, 0, 2].filter((i) => rows[i]).map((i) => (
        <div key={rows[i]!.userId} className={`p${i}`}>
          <b className="avatar">{initials(rows[i]!.name)}</b>
          <strong>{rows[i]!.name}</strong>
          <small>{rows[i]!.points} pts</small>
          <i>{i + 1}</i>
        </div>
      ))}
    </div>
  )
}

/** Tu puesto y lo que te falta para subir */
function MyPlace({ rows, userId, basic, hidden, table, open, onToggle }: { rows: LeagueRow[]; userId: string; basic: boolean; hidden: boolean; table: GradePoints; open: boolean; onToggle: () => void }) {
  const at = rows.findIndex((r) => r.userId === userId)
  // Sin puesto (oculto o sin ascensiones) la tarjeta sigue sirviendo para abrir el ranking
  if (at < 0) {
    return (
      <button type="button" className="me-card" aria-expanded={open} onClick={onToggle}>
        <p className="muted">{!basic ? 'No sales en el ranking: para eso hace falta la Básica'
          : hidden ? 'No sales en el ranking: así lo has elegido en tu perfil' : 'Sin puntos este mes: apunta un bloque y entras en el ranking'}</p>
        <span className="rank-open">{open ? 'Ocultar el ranking ▴' : 'Ver el ranking ▾'}</span>
      </button>
    )
  }
  const mine = rows[at]!
  const goal = at === 0 ? null : rows[Math.min(at - 1, 2)]!
  // El bloque más fácil que basta para pasar a quien va delante
  const gap = goal ? goal.points - mine.points : 0
  const grade = FONT_GRADES.findIndex((_, g) => pointsFor(g, table) > gap)
  const hint = !goal || grade < 0 ? ''
    : `un ${gradeLabel(grade)} más y ${at >= 3 ? 'subes al podio' : 'pasas delante'}`
  return (
    <button type="button" className="me-card" aria-expanded={open} onClick={onToggle}>
      <div className="top"><span className="pos">{at + 1}.º</span><span className="pts">{mine.points} pts</span><span className="muted">de {rows.length}</span></div>
      {goal && goal.points > 0 && <div className="bar" style={{ '--w': `${Math.round(mine.points / goal.points * 100)}%` } as React.CSSProperties}><i /></div>}
      <p className="muted">{goal ? <>A {gap} pts del {Math.min(at, 3)}.º{hint && <>: <strong style={{ color: 'var(--text)' }}>{hint}</strong></>}</> : 'Vas en cabeza'}</p>
      <span className="rank-open">{open ? 'Ocultar el ranking ▴' : 'Ver el ranking ▾'}</span>
    </button>
  )
}

/** El ranking del mes en el sitio actual y los retos de cada uno. Solo para miembros. */
export function CommunityPage({ today = todayLocal() }: { today?: string }) {
  const { profile, refreshProfile } = useAuth()
  const userId = profile!.id
  const basic = useBasic()
  const plan = <Link to="/perfil/cuenta">Ver mi suscripción</Link>
  const current = today.slice(0, 7)
  const [month, setMonth] = useState(current)
  const [loaded, setLoaded] = useState<{ month: string; climbs: GroupClimb[] }>()
  const [recent, setRecent] = useState<GroupClimb[]>([])
  const [walls, setWalls] = useState<ReadonlySet<string> | null>(null)
  const [leaving, setLeaving] = useState<{ id: string; name: string; ends_on: string }[]>([])
  const [table, setTable] = useState<GradePoints | null>(null)
  const [mine, setMine] = useState<{ climbs: GroupClimb[]; sets: string[] }>()
  const [challenges, setChallenges] = useState<Challenges>((profile!.challenges ?? {}) as Challenges)
  const [explain, setExplain] = useState(false)
  const [showRank, setShowRank] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    // Sin paredes o sin tabla se enseña todo con los puntos de partida
    listPublishedWalls().then((w) => {
      if (!alive) return
      const here = siteWalls(w)
      setWalls(new Set(here.map((x) => x.id)))
      setLeaving(here.flatMap((x) => (isLeaving(x.ends_on, today) ? [{ id: x.id, name: x.name, ends_on: x.ends_on }] : [])))
    }, () => { if (alive) setWalls(new Set()) })
    listGradePoints().then((t) => { if (alive) setTable(t) }, () => { if (alive) setTable({}) })
    listClimbs({ from: daysBefore(today, 90) }).then((c) => { if (alive) setRecent(c) }, () => {})
    return () => { alive = false }
  }, [today])

  useEffect(() => {
    let alive = true
    listClimbs(periodRange('month', `${month}-01`))
      .then((climbs) => { if (alive) setLoaded({ month, climbs }) })
      .catch(() => { if (alive) setError('No se pudo cargar el ranking') })
    return () => { alive = false }
  }, [month])

  useEffect(() => {
    let alive = true
    Promise.all([listClimbs({ userId }), listMySets(userId)])
      .then(([climbs, sets]) => { if (alive) setMine({ climbs, sets }) })
      .catch(() => { if (alive) setError('No se pudieron cargar tus retos') })
    return () => { alive = false }
  }, [userId])

  const hidden = Boolean(profile!.hide_ranking) || !basic
  const here = (list: GroupClimb[]) => list
    .filter((c) => !walls?.size || !c.versionId || walls.has(c.versionId))
    .map((c) => (c.userId === userId ? { ...c, hidden } : c))
  const climbs = loaded?.month === month && walls && table ? here(loaded.climbs) : null
  const rows = climbs && league(climbs, table!)
  // Bloques distintos y grado máximo de cada uno
  const detail = new Map(climbs ? ranking(climbs).byCount.map((r) => [r.userId, r]) : [])

  return (
    <main className="narrow comunidad">
      <h1>Comunidad</h1>
      <ProfileButton />
      {error && <p role="alert" className="error">{error}</p>}

      {leaving.length > 0 && (
        <ul className="grupo bye" aria-label="Paredes que se despiden">
          {leaving.map((w) => (
            <li key={w.id}><Link className="rowlink" to={`/despedida/${w.id}`}><span className="txt"><strong>{daysLeftText(w.ends_on, today)}</strong><small>{daysLeft(w.ends_on, today) >= 0 ? `Despedida de «${w.name}»: lo que te falta por hacer` : `Así ha sido «${w.name}»`}</small></span></Link></li>
          ))}
        </ul>
      )}

      <div className="month-nav">
        <button type="button" className="icon-btn" aria-label="Mes anterior" disabled={month <= shiftMonth(current, -11)} onClick={() => setMonth(shiftMonth(month, -1))}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></button>
        <strong aria-live="polite">{monthLabel(month, '')}</strong>
        <button type="button" className="icon-btn" aria-label="Mes siguiente" disabled={month >= current} onClick={() => setMonth(shiftMonth(month, 1))}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg></button>
      </div>

      {!rows && !error && <p className="muted" aria-busy="true">Cargando…</p>}
      {!basic && rows?.length === 0 && <p className="muted read-only">Para salir en el ranking hace falta la Básica. Lo que apuntas queda en tu progreso. {plan}</p>}
      {basic && rows?.length === 0 && <p className="muted">Nadie ha apuntado ascensiones este mes</p>}
      {rows && rows.length > 0 && (
        <>
          <MyPlace rows={rows} userId={userId} basic={basic} hidden={hidden} table={table ?? {}} open={showRank} onToggle={() => setShowRank(!showRank)} />
          {!basic && <p className="muted read-only">{plan}</p>}
          <Podium rows={rows} />
          {showRank && (<>
          <ol className="ranking pts" aria-label="Ranking por puntos">
            {rows.map((r, i) => (
              <li key={r.userId} className={r.userId === userId ? 'me' : ''}>
                <span>{i + 1}</span>
                <span className="av">{initials(r.name)}</span>
                <span className="who"><strong>{r.userId === userId ? 'Tú' : r.name}</strong><small>{blocks(detail.get(r.userId)!.count)} · máx. {gradeLabel(detail.get(r.userId)!.best)}</small></span>
                <b className="p">{r.points}<small>pts</small></b>
              </li>
            ))}
          </ol>
          <button type="button" className="info-link" onClick={() => setExplain(true)}>ⓘ ¿Cómo se cuentan los puntos?</button>
          </>)}
        </>
      )}

      <section aria-labelledby="retos-titulo">
        <ChallengeSet challenges={challenges} mine={mine?.climbs ?? null} sets={mine?.sets ?? []} today={today} points={table ?? {}}
          onChange={(period, next) => {
            const before = challenges
            const after = { ...challenges, [period]: next }
            if (!next) delete after[period]
            setChallenges(after)
            setError(null)
            savePreferences(userId, { challenges: after }).then(refreshProfile)
              .catch(() => { setChallenges(before); setError('No se pudo guardar') })
          }} />
      </section>

      <Kings climbs={here(recent)} today={today} userId={userId} />
      {climbs && <Activity climbs={climbs.filter((c) => !c.hidden)} recent={here(recent)} today={today} />}

      {explain && (
        <Sheet title="¿Cómo se cuentan los puntos?" onClose={() => setExplain(false)}>
          <p className="muted">Cada bloque distinto que haces en el mes suma una vez, según su grado. Repetirlo no suma más. Solo cuenta este rocódromo.</p>
          <ul className="grade-points">{FONT_GRADES.map((g, i) => <li key={g}><label>{g}</label><strong>{pointsFor(i, table ?? {})} pts</strong></li>)}</ul>
          <div className="sheet-actions"><button type="button" onClick={() => setExplain(false)}>Entendido</button></div>
        </Sheet>
      )}
      <Guide screen="comunidad" />
      <TabBar />
    </main>
  )
}
