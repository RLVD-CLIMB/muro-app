// Liga del mes y Actividad del grupo, calculadas en el cliente con las ascensiones del mes.
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { listGradePoints } from '../data/gradePoints.ts'
import { listProblems, type ProblemListItem } from '../data/problems.ts'
import { listPublishedWalls } from '../data/wallsApi.ts'
import type { GroupClimb } from '../lib/community.ts'
import { FONT_GRADES, gradeLabel } from '../lib/grades.ts'
import { initials } from '../lib/initials.ts'
import { league, pointsFor, type GradePoints } from '../lib/league.ts'
import { useWallData } from '../problems/useBrowse.ts'
import { ProblemThumb } from '../problems/ProblemThumb.tsx'

export function League({ climbs, userId }: { climbs: GroupClimb[]; userId: string }) {
  const [table, setTable] = useState<GradePoints | null>(null)
  // Si no se pueden leer, valen los de partida
  useEffect(() => { listGradePoints().then(setTable, () => setTable({})) }, [])
  if (!table) return <p className="muted" aria-busy="true">Cargando…</p>
  const rows = league(climbs, table)
  if (!rows.length) return <p className="muted">Nadie ha apuntado ascensiones este mes</p>
  return (
    <>
      <p className="muted">Cada bloque distinto suma puntos según su grado. Los tres primeros suben de liga a fin de mes.</p>
      <details className="liga-puntos">
        <summary>Puntos por grado</summary>
        <p className="muted">{FONT_GRADES.map((g, i) => `${g}: ${pointsFor(i, table)}`).join(' · ')}</p>
      </details>
      <ol className="ranking liga" aria-label="Liga del mes">
        {rows.map((r, i) => (
          <li key={r.userId} className={`${r.userId === userId ? 'me' : ''}${i === 2 && rows.length > 3 ? ' corte' : ''}`}>
            <span>{i + 1}</span><b className="avatar">{initials(r.name)}</b><strong>{r.name}</strong><em>{r.points} pts</em>
          </li>
        ))}
      </ol>
    </>
  )
}

const ago = (iso: string) => {
  const h = Math.round((Date.now() - Date.parse(iso)) / 3_600_000)
  return h < 1 ? 'ahora' : h < 24 ? `hace ${h} h` : h < 48 ? 'ayer' : `hace ${Math.round(h / 24)} días`
}

export function Activity({ climbs }: { climbs: GroupClimb[] }) {
  const [active, setActive] = useState<{ id: string; problems: ProblemListItem[] }>()
  useEffect(() => {
    let alive = true
    listPublishedWalls().then(async (ws) => {
      const a = ws.find((w) => w.is_active)
      if (a && alive) setActive({ id: a.id, problems: await listProblems(a.id) })
    }).catch(() => {})
    return () => { alive = false }
  }, [])
  const { wall } = useWallData(active?.id)
  const byId = new Map(active?.problems.map((p) => [p.id, p]))
  const recent = [...climbs].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 25)
  if (!recent.length) return <p className="muted">Aún no hay actividad este mes</p>
  return (
    <ul className="actividad" aria-label="Actividad del grupo">
      {recent.map((c, i) => {
        const p = byId.get(c.problemId)
        return (
          <li key={`${c.userId}-${c.problemId}-${i}`}>
            <Link to={`/bloques/${c.problemId}`}>
              <span className="thumb-box">
                {p && wall ? <ProblemThumb wall={wall} roles={p.roles} since={p.created_at} /> : <span className="thumb" />}
                <b className="g">{gradeLabel(c.grade)}</b>
              </span>
              <span className="info">
                <strong>{c.name} hizo {p?.name ?? 'un bloque'}</strong>
                <span className="muted">{ago(c.createdAt)}</span>
              </span>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
