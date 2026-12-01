import { useEffect, useState } from 'react'
import { useAuth } from '../auth/AuthProvider.tsx'
import { listClimbs, listMySets, savePreferences, type Challenges } from '../data/community.ts'
import { PERIODS, periodRange, ranking, type GroupClimb, type RankRow } from '../lib/community.ts'
import { gradeLabel } from '../lib/grades.ts'
import { TabBar } from '../ui/TabBar.tsx'
import { ChallengeCard } from './ChallengeCard.tsx'

const todayLocal = () => new Date().toLocaleDateString('sv-SE')
const monthName = (m: string) => new Date(`${m}-15T12:00:00`).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })
const shiftMonth = (m: string, by: number) => {
  const n = Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1 + by
  return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}`
}

function List({ title, rows, value, userId }: { title: string; rows: RankRow[]; value: (r: RankRow) => string; userId: string }) {
  return (
    <>
      <h3>{title}</h3>
      <ol className="ranking" aria-label={title}>
        {rows.map((r, i) => (
          <li key={r.userId} className={r.userId === userId ? 'me' : ''}>
            <span>{i + 1}</span><strong>{r.name}</strong><span>{value(r)}</span>
          </li>
        ))}
      </ol>
    </>
  )
}

/** Ranking del mes y los retos de cada uno. Solo para miembros. */
export function CommunityPage({ today = todayLocal() }: { today?: string }) {
  const { profile, refreshProfile } = useAuth()
  const userId = profile!.id
  const current = today.slice(0, 7)
  const [month, setMonth] = useState(current)
  const [loaded, setLoaded] = useState<{ month: string; climbs: GroupClimb[] }>()
  const [mine, setMine] = useState<{ climbs: GroupClimb[]; sets: string[] }>()
  const [hidden, setHidden] = useState(Boolean(profile!.hide_ranking))
  const [challenges, setChallenges] = useState<Challenges>((profile!.challenges ?? {}) as Challenges)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    listClimbs(periodRange('month', `${month}-01`))
      .then((climbs) => { if (alive) setLoaded({ month, climbs }) })
      .catch(() => { if (alive) setError('No se pudo cargar el ranking') })
    return () => { alive = false }
    // `hidden`: al ocultarse o mostrarse cambia quién sale
  }, [month, hidden])

  useEffect(() => {
    let alive = true
    Promise.all([listClimbs({ userId }), listMySets(userId)])
      .then(([climbs, sets]) => { if (alive) setMine({ climbs, sets }) })
      .catch(() => { if (alive) setError('No se pudieron cargar tus retos') })
    return () => { alive = false }
  }, [userId])

  async function save(patch: { hide_ranking?: boolean; challenges?: Challenges }, undo: () => void) {
    setError(null)
    try {
      await savePreferences(userId, patch)
      await refreshProfile()
    } catch {
      undo()
      setError('No se pudo guardar')
    }
  }

  const rank = loaded?.month === month
    // La propia marca manda desde ya, aunque la lista se haya leído antes de guardarla
    ? ranking(loaded.climbs.map((c) => (c.userId === userId ? { ...c, hidden } : c)))
    : null

  return (
    <main className="narrow">
      <h1>Comunidad</h1>
      {error && <p role="alert" className="error">{error}</p>}

      <section aria-labelledby="ranking-titulo">
        <h2 id="ranking-titulo">Ranking del mes</h2>
        <div className="month-nav">
          <button type="button" className="secondary" aria-label="Mes anterior" onClick={() => setMonth(shiftMonth(month, -1))}>‹</button>
          <span>{monthName(month)}</span>
          <button type="button" className="secondary" aria-label="Mes siguiente" disabled={month >= current}
            onClick={() => setMonth(shiftMonth(month, 1))}>›</button>
        </div>
        {!rank && !error && <p className="muted" aria-busy="true">Cargando…</p>}
        {rank && rank.byCount.length === 0 && <p className="muted">Nadie ha apuntado ascensiones este mes</p>}
        {rank && rank.byCount.length > 0 && (
          <>
            <List title="Más bloques" rows={rank.byCount} userId={userId} value={(r) => `${r.count} ${r.count === 1 ? 'bloque' : 'bloques'}`} />
            <List title="Grado más duro" rows={rank.byGrade} userId={userId} value={(r) => gradeLabel(r.best)} />
          </>
        )}
        <label className="hide-row">
          <span>No salir en el ranking</span>
          <button type="button" role="switch" className="switch" aria-checked={hidden} aria-label="No salir en el ranking"
            onClick={() => { setHidden(!hidden); save({ hide_ranking: !hidden }, () => setHidden(hidden)) }} />
        </label>
      </section>

      <section aria-labelledby="retos-titulo">
        <h2 id="retos-titulo">Mis retos</h2>
        <ul className="challenges">
          {PERIODS.map((period) => (
            <ChallengeCard key={period} period={period} challenge={challenges[period]} mine={mine?.climbs ?? null}
              sets={mine?.sets ?? []} today={today}
              onChange={(next) => {
                const before = challenges
                const after = { ...challenges, [period]: next }
                if (!next) delete after[period]
                setChallenges(after)
                save({ challenges: after }, () => setChallenges(before))
              }} />
          ))}
        </ul>
      </section>
      <TabBar />
    </main>
  )
}
