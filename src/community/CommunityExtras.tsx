// Lo último del sitio y quién reina en sus bloques, calculado en el cliente.
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { listProblems, type ProblemListItem } from '../data/problems.ts'
import { king, type GroupClimb } from '../lib/community.ts'
import { gradeLabel } from '../lib/grades.ts'
import { initials } from '../lib/initials.ts'
import { MAX_ATTEMPTS } from '../lib/attempts.ts'
import { useWallsData } from '../problems/useBrowse.ts'
import { ProblemThumb } from '../problems/ProblemThumb.tsx'

const ago = (iso: string) => {
  const h = Math.round((Date.now() - Date.parse(iso)) / 3_600_000)
  return h < 1 ? 'ahora' : h < 24 ? `hace ${h} h` : h < 48 ? 'ayer' : `hace ${Math.round(h / 24)} días`
}

const byProblem = (climbs: GroupClimb[]) => {
  const out = new Map<string, GroupClimb[]>()
  for (const c of climbs) out.set(c.problemId, [...(out.get(c.problemId) ?? []), c])
  return out
}

/** Cuántos bloques tiene cada rey; `climbs` son las de los últimos 90 días */
export function Kings({ climbs, today, userId }: { climbs: GroupClimb[]; today: string; userId?: string }) {
  const crowns = new Map<string, { name: string; n: number }>()
  for (const group of byProblem(climbs).values()) {
    const top = king(group, today)
    if (top) crowns.set(top.userId, { name: top.name, n: (crowns.get(top.userId)?.n ?? 0) + 1 })
  }
  const rows = [...crowns].sort((a, b) => b[1].n - a[1].n || a[1].name.localeCompare(b[1].name, 'es')).slice(0, 3)
  if (!rows.length) return null
  return (
    <section aria-labelledby="reyes-titulo">
      <div className="sec-head"><h2 id="reyes-titulo">Reyes del muro</h2><Link to="/?ver=lista">Quítales la corona ›</Link></div>
      <ul className="hscroll" aria-label="Reyes del muro">
        {rows.map(([id, r]) => (
          <li key={id}>
            <Link className="king" to="/?ver=lista">
              <span className="av">{initials(r.name)}</span>
              <span><strong>{id === userId ? 'Tú' : r.name}</strong><small>{r.n} {r.n === 1 ? 'bloque' : 'bloques'}</small></span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function Activity({ climbs, recent, today }: { climbs: GroupClimb[]; recent: GroupClimb[]; today: string }) {
  const [all, setAll] = useState(false)
  const last = [...climbs].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, all ? 20 : 3)
  // Se cargan los bloques de las paredes de lo que se enseña, también si ya no están montadas
  const ids = [...new Set(last.flatMap((c) => (c.versionId ? [c.versionId] : [])))]
  const key = ids.join(',')
  const [problems, setProblems] = useState<ProblemListItem[]>([])
  useEffect(() => {
    if (!key) return
    let alive = true
    Promise.all(key.split(',').map((id) => listProblems(id))).then((p) => { if (alive) setProblems(p.flat()) }, () => {})
    return () => { alive = false }
  }, [key])
  const { walls } = useWallsData(ids)
  const byId = new Map(problems.map((p) => [p.id, p]))
  if (!last.length) return null
  const past = byProblem(recent)
  /** Con esta ascensión pasó a ser quien más veces lo ha hecho, quitándoselo a otra persona */
  const crowned = (c: GroupClimb) => {
    const group = past.get(c.problemId) ?? []
    const before = king(group.filter((x) => x.createdAt < c.createdAt), today)
    const after = king(group.filter((x) => x.createdAt <= c.createdAt), today)
    return Boolean(before && after?.userId === c.userId && before.userId !== c.userId)
  }
  return (
    <section aria-labelledby="ultimo-titulo">
      <div className="sec-head">
        <h2 id="ultimo-titulo">Lo último</h2>
        {!all && climbs.length > 3 && <button type="button" className="link" onClick={() => setAll(true)}>Ver todo ›</button>}
      </div>
      <ul className="grupo feed" aria-label="Actividad del grupo">
        {last.map((c, i) => {
          const p = byId.get(c.problemId)
          const wall = p && walls.get(p.version_id)
          const how = c.attempts === 1 ? '⚡ Flash' : c.attempts ? `${c.attempts >= MAX_ATTEMPTS ? `${MAX_ATTEMPTS}+` : c.attempts} intentos` : null
          return (
            <li key={`${c.userId}-${c.problemId}-${i}`}>
              <Link className="rowlink" to={`/bloques/${c.problemId}`}>
                <span className="thumb-box">
                  {p && wall ? <ProblemThumb wall={wall} roles={p.roles} since={p.created_at} /> : <span className="thumb" />}
                  <b className="g">{gradeLabel(c.grade)}</b>
                </span>
                <span className="txt">
                  <strong>{c.name} · {p?.name ?? 'un bloque'}</strong>
                  <small>{[ago(c.createdAt), how, crowned(c) && 'nueva corona 👑'].filter(Boolean).join(' · ')}</small>
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
