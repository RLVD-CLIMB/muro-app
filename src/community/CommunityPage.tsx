import { useEffect, useState } from 'react'
import { useAuth } from '../auth/AuthProvider.tsx'
import { listClimbs, listMySets, savePreferences, type Challenges } from '../data/community.ts'
import { periodRange, ranking, type GroupClimb, type RankRow } from '../lib/community.ts'
import { gradeLabel } from '../lib/grades.ts'
import { initials } from '../lib/initials.ts'
import { ProfileButton } from '../ui/ProfileButton.tsx'
import { TabBar } from '../ui/TabBar.tsx'
import { ChallengeSet } from './Challenges.tsx'
import { Activity, League } from './CommunityExtras.tsx'
import { MonthPicker } from './MonthPicker.tsx'

const todayLocal = () => new Date().toLocaleDateString('sv-SE')
const shiftMonth = (m: string, by: number) => {
  const n = Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1 + by
  return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}`
}

const count = (r: RankRow) => `${r.count} ${r.count === 1 ? 'bloque' : 'bloques'}`

/** Los tres primeros, el primero en el centro y más alto, como un podio */
function Podium({ rows, value }: { rows: RankRow[]; value: (r: RankRow) => string }) {
  const top = rows.slice(0, 3)
  if (top.length === 0) return null
  return (
    <div className="podium" aria-hidden="true">
      {[1, 0, 2].filter((i) => top[i]).map((i) => (
        <div key={top[i]!.userId} className={`p${i}`}>
          <b className="avatar">{initials(top[i]!.name)}</b>
          <strong>{top[i]!.name}</strong>
          <small>{value(top[i]!)}</small>
          <i>{i + 1}</i>
        </div>
      ))}
    </div>
  )
}

/** Posición, nombre, bloques y grado: en este orden en las dos listas */
function List({ title, rows, userId }: { title: string; rows: RankRow[]; userId: string }) {
  return (
    <ol className="ranking" aria-label={title}>
      {rows.map((r, i) => (
        <li key={r.userId} className={r.userId === userId ? 'me' : ''}>
          <span>{i + 1}</span><strong>{r.name}</strong><span>{count(r)}</span><em>{gradeLabel(r.best)}</em>
        </li>
      ))}
    </ol>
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
  const months = Array.from({ length: 12 }, (_, i) => shiftMonth(current, -i))
  const [by, setBy] = useState<'count' | 'grade'>('count')
  const [tab, setTab] = useState<'clasificacion' | 'liga' | 'actividad'>('clasificacion')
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
      <ProfileButton />
      {error && <p role="alert" className="error">{error}</p>}

      <div className="seg comunidad-tabs" role="tablist" aria-label="Apartados">
        <button type="button" role="tab" aria-selected={tab === 'clasificacion'} aria-pressed={tab === 'clasificacion'} onClick={() => setTab('clasificacion')}>Clasificación</button>
        <button type="button" role="tab" aria-selected={tab === 'liga'} aria-pressed={tab === 'liga'} onClick={() => setTab('liga')}>Liga</button>
        <button type="button" role="tab" aria-selected={tab === 'actividad'} aria-pressed={tab === 'actividad'} onClick={() => setTab('actividad')}>Actividad</button>
      </div>
      {tab === 'clasificacion' && (
        <>
      <section aria-labelledby="retos-titulo">
        <ChallengeSet challenges={challenges} mine={mine?.climbs ?? null} sets={mine?.sets ?? []} today={today}
          onChange={(period, next) => {
            const before = challenges
            const after = { ...challenges, [period]: next }
            if (!next) delete after[period]
            setChallenges(after)
            save({ challenges: after }, () => setChallenges(before))
          }} />
      </section>
      <section aria-labelledby="ranking-titulo">
        <h2 id="ranking-titulo">Ranking mensual</h2>
        <MonthPicker month={month} current={current} months={months} onChange={setMonth} />
        {!rank && !error && <p className="muted" aria-busy="true">Cargando…</p>}
        {rank && rank.byCount.length === 0 && <p className="muted">Nadie ha apuntado ascensiones este mes</p>}
        {rank && rank.byCount.length > 0 && (
          <>
            {(() => {
              const rows = by === 'count' ? rank.byCount : rank.byGrade
              const value = by === 'count' ? count : (r: RankRow) => gradeLabel(r.best)
              return (
                <>
                  <Podium rows={rows} value={value} />
                  <div className="seg" role="group" aria-label="Ordenar el ranking">
                    <button type="button" aria-pressed={by === 'count'} onClick={() => setBy('count')}>Más bloques</button>
                    <button type="button" aria-pressed={by === 'grade'} onClick={() => setBy('grade')}>Grado más duro</button>
                  </div>
                  <List title={by === 'count' ? 'Más bloques' : 'Grado más duro'} rows={rows} userId={userId} />
                </>
              )
            })()}
          </>
        )}
        <label className="hide-row">
          <span>No salir en el ranking</span>
          <button type="button" role="switch" className="switch" aria-checked={hidden} aria-label="No salir en el ranking"
            onClick={() => { setHidden(!hidden); save({ hide_ranking: !hidden }, () => setHidden(hidden)) }} />
        </label>
      </section>

        </>
      )}
      {tab !== 'clasificacion' && (
        <section>
          <MonthPicker month={month} current={current} months={months} onChange={setMonth} />
          {!rank && !error && <p className="muted" aria-busy="true">Cargando…</p>}
          {rank && tab === 'liga' && <League climbs={loaded!.climbs.map((c) => (c.userId === userId ? { ...c, hidden } : c))} userId={userId} />}
          {rank && tab === 'actividad' && <Activity climbs={loaded!.climbs} />}
        </section>
      )}

      <TabBar />
    </main>
  )
}
