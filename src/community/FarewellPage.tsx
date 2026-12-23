import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { listClimbs } from '../data/community.ts'
import { listProblems, type ProblemListItem } from '../data/problems.ts'
import type { WallData } from '../data/walls.ts'
import { loadVersion } from '../data/wallsApi.ts'
import type { GroupClimb } from '../lib/community.ts'
import { daysLeft, daysLeftText, farewell } from '../lib/farewell.ts'
import { profileInitials } from '../lib/initials.ts'
import { localToday } from '../lib/today.ts'
import { problemMeta } from '../problems/filters.ts'
import { Thumb } from '../problems/SetterPage.tsx'
import { BackLink } from '../ui/BackLink.tsx'
import { TabBar } from '../ui/TabBar.tsx'

const SHOWN = 6

function Blocks({ label, list, wall }: { label: string; list: ProblemListItem[]; wall: WallData }) {
  return (
    <ul className="grupo a-list" aria-label={label}>
      {list.map((p) => (
        <li key={p.id}><Link className="rowlink" to={`/bloques/${p.id}`}><Thumb p={p} wall={wall} />
          <span className="txt"><strong>{p.name}</strong><small>{problemMeta(p)}</small></span></Link></li>
      ))}
    </ul>
  )
}

/** Antes de cambiar las presas: lo que te queda por hacer, los mejores bloques y lo que ha dado de sí la pared. */
export function FarewellPage({ today = localToday() }: { today?: string }) {
  const { id = '' } = useParams()
  const userId = useAuth().profile!.id
  const [data, setData] = useState<{ wall: WallData; problems: ProblemListItem[]; climbs: GroupClimb[] } | null>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let alive = true
    Promise.all([loadVersion(id), listProblems(id), listClimbs({})])
      .then(([wall, problems, climbs]) => { if (alive) setData(wall && { wall, problems, climbs: climbs.filter((c) => c.versionId === id) }) },
        () => { if (alive) setFailed(true) })
    return () => { alive = false }
  }, [id])

  const back = <div className="nav-top"><BackLink to="/comunidad" label="Comunidad" /></div>
  const endsOn = data?.wall.version.ends_on
  if (!data || !endsOn) {
    return <main className="narrow autor">{back}<p className="muted" aria-busy={data === undefined && !failed}>{failed ? 'No se pudo cargar la despedida' : data === undefined ? 'Cargando…' : 'Esta pared no tiene fecha de despedida'}</p><TabBar /></main>
  }
  const { version } = data.wall
  const f = farewell(data.problems, data.climbs, userId)
  const open = version.is_active && daysLeft(endsOn, today) >= 0

  return (
    <main className="narrow autor">
      {back}
      <header className="bye-head"><h1>{version.name}</h1><p className="muted">{daysLeftText(endsOn, today)}</p></header>
      {open && (
        <section aria-labelledby="ultima">
          <div className="sec-head"><h2 id="ultima">Tu última oportunidad</h2>{f.chances.length > SHOWN && <Link to={`/?hechos=notMine&ver=lista&paredes=${id}`}>Ver los {f.chances.length} ›</Link>}</div>
          {f.chances.length ? <Blocks label="Bloques que te faltan" list={f.chances.slice(0, SHOWN)} wall={data.wall} />
            : <p className="muted">{f.blocks ? 'Has hecho todos los bloques de esta pared.' : 'Esta pared no tiene bloques.'}</p>}
        </section>
      )}
      <section aria-labelledby="tuyo">
        <div className="sec-head"><h2 id="tuyo">Lo que has hecho tú</h2></div>
        <dl className="tiles stats">
          <div><dt>Bloques</dt><dd>{f.mine.done} <small>de {f.blocks}</small></dd></div>
          <div><dt>A la primera</dt><dd>{f.mine.flash}</dd></div>
          <div><dt>Creados</dt><dd>{f.mine.set}</dd></div>
        </dl>
      </section>
      {f.best.length > 0 && (
        <section aria-labelledby="mejores">
          <div className="sec-head"><h2 id="mejores">Los mejores bloques</h2></div>
          <Blocks label="Los mejores bloques" list={f.best} wall={data.wall} />
        </section>
      )}
      {f.highlights.length > 0 && (
        <section aria-labelledby="gente">
          <div className="sec-head"><h2 id="gente">Los protagonistas</h2></div>
          <ul className="grupo bye-top" aria-label="Los protagonistas">
            {f.highlights.map((h) => (
              <li key={h.label}><span className="av">{profileInitials({ display_name: h.name })}</span>
                <span className="txt"><strong>{h.userId === userId ? 'Tú' : h.name}</strong><small>{h.label}</small></span><b>{h.n}</b></li>
            ))}
          </ul>
        </section>
      )}
      <TabBar />
    </main>
  )
}
