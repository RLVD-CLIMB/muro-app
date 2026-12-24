import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { lastEnd } from '../lib/assign.ts'
import { TEMPLATES, templatePlan } from '../lib/onboarding.ts'
import { addDays, shortDate } from '../lib/training.ts'
import type { Plan } from '../data/training.ts'
import { ProfileButton } from '../ui/ProfileButton.tsx'
import { Sheet } from '../ui/Sheet.tsx'
import type { Source } from './assignPlan.ts'
import { AssignSheet } from './AssignSheet.tsx'
import { createFromSpec } from './createPlan.ts'
import { Icon } from './icons.tsx'
import { Library } from './Library.tsx'
import { TemplateButton, useOwnTemplates, usePlanBlocks } from './TemplateButton.tsx'
import type { TrainingData } from './TrainingPage.tsx'
import { activeClients, initials } from './useCoachBoard.ts'

type Row = { id: string; name: string; group?: boolean; gone?: boolean; plans: Plan[]; end: string | null }

/** Planes del entrenador: los que sigue cada cliente, las plantillas y los ejercicios. */
export function CoachPlans({ data, me, today, view, person, mode, onChange }: {
  data: TrainingData; me: string; today: string; view?: string; mode?: ReactNode
  /** «Asignar el siguiente»: llega con la persona puesta */
  person?: string
  onChange: () => Promise<unknown>
}) {
  const navigate = useNavigate()
  const { blocks, failed } = usePlanBlocks(data)
  const own = useOwnTemplates(data, me, blocks)
  const templates = view === 'plantillas'
  const exercises = view === 'ejercicios'
  const [assigning, setAssigning] = useState<{ source?: Source; people?: string[] } | null>(person ? { people: [person] } : null)
  const [several, setSeveral] = useState<Row | null>(null)
  const [said, setSaid] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const open = (p: Plan) => void navigate(`/entreno/planes/${p.id}`)
  const ask = (x: { source?: Source; people?: string[] }) => { setSaid(null); setAssigning(x) }
  const invite = () => void navigate('/entreno?tab=clientes', { state: { invitar: true } })
  const endOf = (p: Plan) => lastEnd([p], blocks ?? []) ?? ''
  const row = (id: string, name: string, plans: Plan[], more: Partial<Row> = {}): Row =>
    ({ id, name, plans: [...plans].sort((a, b) => endOf(a).localeCompare(endOf(b))), end: lastEnd(plans, blocks ?? []), ...more })

  const mine = data.plans.filter((p) => p.owner_id === me)
  const planOf = (id: string) => mine.filter((p) => p.client_id === id)
  const groups = data.groups.filter((g) => g.coach_id === me)
  const clients = activeClients(data, me)
  const past = [...new Set(mine.flatMap((p) => (p.client_id && p.client_id !== me && !clients.includes(p.client_id) ? [p.client_id] : [])))]
  const name = (id: string) => data.names.get(id) ?? 'Miembro'
  const inGroupPlan = (id: string) => groups.some((g) => g.members.includes(id) && mine.some((p) => p.group_id === g.id))
  const running = (r: Row) => (r.end && r.end >= today ? r.end : '')
  const rows = [
    // Quien sigue el plan de su grupo sale en la fila del grupo
    ...clients.filter((id) => planOf(id).length > 0 || !inGroupPlan(id)).map((id) => row(id, name(id), planOf(id))),
    ...groups.map((g) => row(g.id, `Grupo ${g.name}`, mine.filter((p) => p.group_id === g.id), { group: true })),
  ].sort((a, b) => running(a).localeCompare(running(b)) || a.name.localeCompare(b.name, 'es'))
  rows.push(...past.map((id) => row(id, name(id), planOf(id), { gone: true })))
  if (planOf(me).length) rows.push(row(me, 'Yo', planOf(me)))

  function status(r: Row): [string, string?] {
    const last = r.plans.at(-1)
    if (r.gone) return [`Ya no es tu cliente · ${last!.name}`]
    if (!last || !r.end) return ['Sin plan', 'bad']
    if (r.end < today) return [`Se acabó el ${shortDate(r.end)} · ${last.name}`, 'bad']
    return r.end <= addDays(today, 7) ? [`Se acaba el ${shortDate(r.end)} · ${last.name}`, 'warn'] : [`Hasta el ${shortDate(r.end)} · ${last.name}`]
  }

  function create() {
    setBusy(true)
    setError(null)
    createFromSpec(templatePlan(TEMPLATES.find((t) => t.week.length === 0)!), null, today)
      .then((id) => navigate(`/entreno/planes/${id}`)).catch(() => { setError('No se pudo crear la plantilla'); setBusy(false) })
  }

  return (
    <>
      <div className="title-row coach-title clients-title">
        <h1>Planes</h1>
        {!exercises && <button type="button" className="plus" aria-label={templates ? 'Plantilla nueva' : 'Asignar un plan'} disabled={busy} onClick={() => (templates ? create() : ask({}))}>+</button>}
      </div>
      <ProfileButton />
      {mode}
      <div className="seg" role="group" aria-label="Qué planes">
        <button type="button" aria-pressed={!templates && !exercises} onClick={() => void navigate('/entreno?tab=planes')}>De clientes</button>
        <button type="button" aria-pressed={templates} onClick={() => void navigate('/entreno?tab=planes&ver=plantillas')}>Plantillas</button>
        <button type="button" aria-pressed={exercises} onClick={() => void navigate('/entreno?tab=planes&ver=ejercicios')}>Ejercicios</button>
      </div>
      {said && <p className="saved" role="status">✓ Asignado {said}</p>}
      {(error || failed) && <p role="alert" className="error">{error ?? 'No se pudieron leer los planes'}</p>}
      {exercises && <Library me={me} />}
      {!exercises && !blocks && !failed && <p className="muted" aria-busy="true">Cargando…</p>}

      {!templates && !exercises && blocks && (
        <>
          {clients.length === 0 && groups.length === 0 && (
            <div className="empty">
              <h2>Aún no tienes clientes</h2>
              <p>Invita a alguien y, mientras acepta, prepara su plan en «Plantillas».</p>
              <button type="button" className="big-button" onClick={invite}>Invitar a un cliente</button>
            </div>
          )}
          {rows.length > 0 && <ul className="cl-list de-clientes" aria-label="Planes de clientes">
            {rows.map((r) => {
              const [text, tone] = status(r)
              const give = () => ask({ people: [r.id] })
              return (
                <li key={r.id}>
                  <button type="button" className="cl-row" onClick={() => (r.plans.length === 0 ? give() : r.plans.length === 1 ? open(r.plans[0]!) : setSeveral(r))}>
                    <span className="av" aria-hidden="true">{r.group ? <Icon name="grupo" size={20} /> : initials(r.id === me ? name(me) : r.name)}</span>
                    <span className="who"><strong>{r.name}</strong><small className={tone && `at-${tone}`}>{text}</small></span>
                    {!tone && <span className="chev" aria-hidden="true">›</span>}
                  </button>
                  {tone && <button type="button" className="da" aria-label={`Asignar un plan a ${r.name}`} onClick={give}>Asignar</button>}
                </li>
              )
            })}
          </ul>}
        </>
      )}

      {templates && blocks && (
        <>
          <h2 className="planes-h">Tuyas</h2>
          {own.length === 0 && <p className="muted">Aún no tienes. Crea una con «+» o guarda como plantilla el plan de un cliente.</p>}
          <section className="templates" aria-label="Tus plantillas">
            {own.map(({ plan, detail, week }) => <TemplateButton key={plan.id} name={plan.name} detail={detail} week={week} onClick={() => open(plan)} />)}
          </section>
          <h2 className="planes-h">De la app</h2>
          <section className="templates" aria-label="Plantillas de la app">
            {TEMPLATES.map((t) => <TemplateButton key={t.name} name={t.name} detail={t.detail} week={t.week} disabled={busy} onClick={() => (t.week.length ? ask({ source: { template: t } }) : create())} />)}
          </section>
        </>
      )}

      {several && (
        <Sheet title={`Planes de ${several.id === me ? name(me) : several.name}`} onClose={() => setSeveral(null)}>
          <ul className="rows">
            {several.plans.map((p) => (
              <li key={p.id}><button type="button" className="row" onClick={() => open(p)}>
                <span className="row-txt"><b>{p.name}</b><small>Del {shortDate(p.start_date)} al {shortDate(endOf(p))}</small></span><span className="chevron" aria-hidden="true">›</span>
              </button></li>
            ))}
          </ul>
        </Sheet>
      )}
      {assigning && (
        <AssignSheet data={data} me={me} today={today} {...assigning} onAssigned={(to) => { setSaid(to); return onChange() }}
          onClose={() => { setAssigning(null); if (person) void navigate('/entreno?tab=planes', { replace: true }) }} />
      )}
    </>
  )
}
