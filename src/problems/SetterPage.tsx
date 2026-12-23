import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { listClimbs } from '../data/community.ts'
import type { ProblemListItem } from '../data/problems.ts'
import type { WallData } from '../data/walls.ts'
import { gradeLabel } from '../lib/grades.ts'
import { profileInitials } from '../lib/initials.ts'
import type { GroupClimb } from '../lib/community.ts'
import { BackLink } from '../ui/BackLink.tsx'
import { TabBar } from '../ui/TabBar.tsx'
import { problemGrade } from './filters.ts'
import { ProblemThumb } from './ProblemThumb.tsx'
import { useBrowse, useWallsData } from './useBrowse.ts'

const stars = (n: number | null) => (n === null ? '–' : n.toFixed(1).replace('.', ','))
const reps = (n: number) => `${n} ${n === 1 ? 'repetición' : 'repeticiones'}`
const day = (iso: string) => new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '')

type Event = { key: string; at: string; p: ProblemListItem; text: string; kind: 'nuevo' | 'rep' }

/** Lo que ha pasado con sus bloques. Nunca qué escala él ni quién ha repetido: se deduciría el grado de alguien */
function activity(mine: ProblemListItem[], climbs: GroupClimb[], id: string): Event[] {
  const byId = new Map(mine.map((p) => [p.id, p]))
  const days = new Map<string, { p: ProblemListItem; at: string; n: number }>()
  for (const c of climbs) {
    const p = byId.get(c.problemId)
    if (!p || c.userId === id) continue
    // Por semanas: una fila por bloque, y así tampoco se adivina quién fue qué día
    const key = `${c.problemId} ${Math.floor(Date.parse(c.climbedOn) / 604_800_000)}`
    const old = days.get(key)
    days.set(key, { p, at: old && old.at > c.climbedOn ? old.at : c.climbedOn, n: (old?.n ?? 0) + 1 })
  }
  return [
    ...mine.map((p): Event => ({ key: p.id, at: p.created_at.slice(0, 10), p, text: 'Bloque nuevo', kind: 'nuevo' })),
    ...[...days].map(([key, { p, at, n }]): Event => ({ key, at, p, text: `Suma ${reps(n)}`, kind: 'rep' })),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 8)
}

export function Thumb({ p, wall }: { p: ProblemListItem; wall: WallData | null }) {
  return (
    <span className="thumb-box">
      {wall ? <ProblemThumb wall={wall} roles={p.roles} since={p.created_at} /> : <span className="thumb" />}
      <b className="g">{gradeLabel(problemGrade(p))}</b>
    </span>
  )
}

function Activity({ events }: { events: Event[] }) {
  if (!events.length) return <p className="muted">Todavía no hay actividad</p>
  return (
    <ul className="grupo a-act" aria-label="Actividad reciente">
      {events.map((e) => (
        <li key={e.key}>
          <Link className="rowlink" to={`/bloques/${e.p.id}`}>
            <span className={`ico ${e.kind}`}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={e.kind === 'nuevo' ? 'M12 6v12M6 12h12' : 'm5 12.5 4.5 4.5L19 7.5'} /></svg></span>
            <span className="txt"><strong>{e.p.name}</strong><small>{e.text}</small></span>
            <span className="val">{day(e.at)}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** Página de quien crea bloques. Solo cuenta lo que ya se ve en sus bloques: ni su grado ni qué escala */
export function SetterPage() {
  const { id = '' } = useParams()
  const from = useLocation().state as { back?: string; label?: string } | null
  const { selected, problems, failed } = useBrowse(null)
  const { walls } = useWallsData(selected.map((w) => w.id))
  const [climbs, setClimbs] = useState<GroupClimb[]>([])
  const [tab, setTab] = useState<'bloques' | 'actividad'>('bloques')
  useEffect(() => { listClimbs({}).then(setClimbs, () => {}) }, [])

  const back = <div className="nav-top"><BackLink to={from?.back ?? '/'} label={from?.label ?? 'Muro'} /></div>
  const mine = (problems ?? []).filter((p) => p.setter_id === id && !p.is_draft).sort((a, b) => b.created_at.localeCompare(a.created_at))
  if (!mine.length) {
    return <main className="narrow autor">{back}<p className="muted" aria-busy={!problems && !failed}>{failed ? 'No se pudo cargar la página' : problems ? 'No tiene bloques en esta pared' : 'Cargando…'}</p><TabBar /></main>
  }
  const name = mine[0]!.setterName
  const wallOf = (p: ProblemListItem) => walls.get(p.version_id) ?? null
  const total = mine.reduce((n, p) => n + p.repeats, 0)
  const rated = mine.filter((p) => p.avg_stars !== null)
  const mean = rated.length ? rated.reduce((n, p) => n + Number(p.avg_stars), 0) / rated.length : null
  const since = new Date(mine.at(-1)!.created_at).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })
  const events = activity(mine, climbs, id)
  const meta = (p: ProblemListItem) => `★ ${stars(p.avg_stars === null ? null : Number(p.avg_stars))} · ${reps(p.repeats)}`

  return (
    <main className="narrow autor">
      {back}
      <header className="a-head"><span className="a-avatar" aria-hidden="true">{profileInitials({ display_name: name })}</span><div><h1>{name}</h1><p className="muted">Crea bloques desde {since}</p></div></header>
      <dl className="tiles stats">
        <div><dt>Bloques</dt><dd>{mine.length}</dd></div>
        <div><dt>Repeticiones</dt><dd>{total}</dd></div>
        <div><dt>Nota media</dt><dd>★ {stars(mean)}</dd></div>
      </dl>
      <Link className="button a-cta" to={`/?autor=${id}`}>Ver sus bloques en el muro</Link>
      <div className="seg" role="group" aria-label="Qué ver">
        <button type="button" aria-pressed={tab === 'bloques'} onClick={() => setTab('bloques')}>Bloques</button>
        <button type="button" aria-pressed={tab === 'actividad'} onClick={() => setTab('actividad')}>Actividad</button>
      </div>
      {tab === 'actividad' ? <Activity events={events} /> : (
        <ul className="grupo a-list" aria-label="Sus bloques">
          {mine.map((p) => (
            <li key={p.id}><Link className="rowlink" to={`/bloques/${p.id}`}><Thumb p={p} wall={wallOf(p)} />
              <span className="txt"><strong>{p.name}</strong><small>{meta(p)}</small></span></Link></li>
          ))}
        </ul>
      )}
      <TabBar />
    </main>
  )
}
