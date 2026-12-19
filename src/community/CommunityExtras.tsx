// Lo último del sitio y quién reina en sus bloques, calculado en el cliente.
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { siteWalls } from '../data/currentSite.ts'
import { listProblems, type ProblemListItem } from '../data/problems.ts'
import { listPublishedWalls } from '../data/wallsApi.ts'
import { king, type GroupClimb } from '../lib/community.ts'
import { gradeLabel } from '../lib/grades.ts'
import { initials } from '../lib/initials.ts'
import { useWallData } from '../problems/useBrowse.ts'
import { ProblemThumb } from '../problems/ProblemThumb.tsx'

const ago = (iso: string) => {
  const h = Math.round((Date.now() - Date.parse(iso)) / 3_600_000)
  return h < 1 ? 'ahora' : h < 24 ? `hace ${h} h` : h < 48 ? 'ayer' : `hace ${Math.round(h / 24)} días`
}

/** Cuántos bloques tiene cada rey; `climbs` son las de los últimos 90 días */
export function Kings({ climbs, today }: { climbs: GroupClimb[]; today: string }) {
  const byProblem = new Map<string, GroupClimb[]>()
  for (const c of climbs) byProblem.set(c.problemId, [...(byProblem.get(c.problemId) ?? []), c])
  const crowns = new Map<string, { name: string; n: number }>()
  for (const group of byProblem.values()) {
    const top = king(group, today)
    if (top) crowns.set(top.userId, { name: top.name, n: (crowns.get(top.userId)?.n ?? 0) + 1 })
  }
  const rows = [...crowns].sort((a, b) => b[1].n - a[1].n || a[1].name.localeCompare(b[1].name, 'es')).slice(0, 3)
  if (!rows.length) return null
  return (
    <section aria-labelledby="reyes-titulo">
      <h2 id="reyes-titulo">Reyes del muro</h2>
      <ul className="hscroll" aria-label="Reyes del muro">
        {rows.map(([id, r]) => (
          <li key={id} className="king"><b className="avatar">{initials(r.name)}</b><strong>{r.name}</strong><small>👑 {r.n}</small></li>
        ))}
      </ul>
    </section>
  )
}

export function Activity({ climbs }: { climbs: GroupClimb[] }) {
  const [active, setActive] = useState<{ id: string; problems: ProblemListItem[] }>()
  useEffect(() => {
    let alive = true
    listPublishedWalls().then(async (ws) => {
      const a = siteWalls(ws).find((w) => w.is_active)
      if (a && alive) setActive({ id: a.id, problems: await listProblems(a.id) })
    }).catch(() => {})
    return () => { alive = false }
  }, [])
  const { wall } = useWallData(active?.id)
  const byId = new Map(active?.problems.map((p) => [p.id, p]))
  const recent = [...climbs].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 8)
  if (!recent.length) return null
  return (
    <section aria-labelledby="ultimo-titulo">
      <h2 id="ultimo-titulo">Lo último</h2>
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
    </section>
  )
}
