import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { lastEnd } from '../lib/assign.ts'
import { TEMPLATES, templatePlan } from '../lib/onboarding.ts'
import { addDays, shortDate } from '../lib/training.ts'
import { copyPlan, deletePlan, type Plan } from '../data/training.ts'
import { ask } from '../ui/ask.ts'
import { BackLink } from '../ui/BackLink.tsx'
import { ProfileButton } from '../ui/ProfileButton.tsx'
import { Sheet } from '../ui/Sheet.tsx'
import { AssignSheet } from './AssignSheet.tsx'
import { createFromSpec } from './createPlan.ts'
import { Icon } from './icons.tsx'
import { Library } from './Library.tsx'
import { CoachQuestionnaires } from './Questionnaires.tsx'
import { TemplateButton, useOwnTemplates, usePlanBlocks } from './TemplateButton.tsx'
import type { TrainingData } from './TrainingPage.tsx'
import { activeClients, initials } from './useCoachBoard.ts'

type Row = { id: string; name: string; group?: boolean; gone?: boolean; plans: Plan[]; end: string | null }

const VIEWS = [['', 'Clientes'], ['plantillas', 'Plantillas'], ['ejercicios', 'Ejercicios'], ['cuestionarios', 'Cuestionarios']] as const

/** Planes del entrenador: los que sigue cada cliente, las plantillas, los ejercicios y los cuestionarios. */
export function CoachPlans({ data, me, today, view, person, mode, onChange }: {
  data: TrainingData; me: string; today: string; view?: string; mode?: ReactNode
  /** «Asignar el siguiente»: llega con la persona puesta */
  person?: string
  onChange: () => Promise<unknown>
}) {
  const navigate = useNavigate()
  const { blocks, failed } = usePlanBlocks(data)
  const own = useOwnTemplates(data, me, blocks)
  const current = VIEWS.find(([v]) => v === view)?.[0] ?? ''
  const templates = current === 'plantillas'
  /** A quién se le está asignando */
  const [assigning, setAssigning] = useState<string[] | null>(person ? [person] : null)
  const [several, setSeveral] = useState<Row | null>(null)
  /** La plantilla que se ha mantenido pulsada */
  const [held, setHeld] = useState<Plan | null>(null)
  /** El «+» de la cabecera: plantilla, ejercicio o cuestionario según la pestaña */
  const [adding, setAdding] = useState(false)
  const [said, setSaid] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const open = (p: Plan) => void navigate(`/entreno/planes/${p.id}`)
  const give = (id: string) => { setSaid(null); setAssigning([id]) }
  const add = () => { setError(null); setAdding(true) }
  const show = (v: string) => { setAdding(false); setError(null); void navigate(`/entreno?tab=planes${v && `&ver=${v}`}`, { replace: true }) }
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

  /** Crea o duplica y abre lo creado */
  function make(action: () => Promise<string>, failure: string) {
    setBusy(true)
    setError(null)
    action().then((id) => navigate(`/entreno/planes/${id}`)).catch(() => { setError(failure); setBusy(false) })
  }
  async function remove(p: Plan) {
    setHeld(null)
    if (!await ask(`¿Eliminar la plantilla «${p.name}»?`, 'Eliminar')) return
    setError(null)
    await deletePlan(p.id).then(onChange).catch(() => setError('No se pudo eliminar la plantilla'))
  }

  const plus = { plantillas: 'Plantilla nueva', ejercicios: 'Ejercicio nuevo', cuestionarios: 'Cuestionario nuevo', '': null }[current]
  const listed = current === '' || templates

  return (
    <>
      <div className="title-row coach-title clients-title con-flecha">
        <BackLink to="/entreno?tab=resumen" label="" name="Volver a Hoy" />
        <h1>Planes</h1>
        {plus && <button type="button" className="plus" aria-label={plus} disabled={busy} onClick={add}>+</button>}
      </div>
      <ProfileButton />
      {mode}
      <div className="seg planes-seg" role="group" aria-label="Qué planes">
        {VIEWS.map(([v, label]) => <button key={v} type="button" aria-pressed={current === v} onClick={() => show(v)}>{label}</button>)}
      </div>
      {said && <p className="saved" role="status">✓ Asignado {said}</p>}
      {((!adding && error) || failed) && <p role="alert" className="error">{error ?? 'No se pudieron leer los planes'}</p>}
      {current === 'ejercicios' && <Library me={me} adding={adding} onAdded={() => setAdding(false)} />}
      {current === 'cuestionarios' && <CoachQuestionnaires adding={adding} onAdded={() => setAdding(false)} />}
      {listed && !blocks && !failed && <p className="muted" aria-busy="true">Cargando…</p>}

      {current === '' && blocks && (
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
              return (
                <li key={r.id}>
                  <button type="button" className="cl-row" onClick={() => (r.plans.length ? setSeveral(r) : give(r.id))}>
                    <span className="av" aria-hidden="true">{r.group ? <Icon name="grupo" size={20} /> : initials(r.id === me ? name(me) : r.name)}</span>
                    <span className="who"><strong>{r.name}</strong><small className={tone && `at-${tone}`}>{text}</small></span>
                    {!tone && <span className="chev" aria-hidden="true">›</span>}
                  </button>
                  {tone && <button type="button" className="da" aria-label={`Asignar un plan a ${r.name}`} onClick={() => give(r.id)}>Asignar</button>}
                </li>
              )
            })}
          </ul>}
        </>
      )}

      {templates && blocks && (own.length === 0 ? (
        <div className="empty">
          <h2>Aún no tienes plantillas</h2>
          <p>Créalas con «+» o guardando como plantilla el plan de un cliente.</p>
          <button type="button" className="big-button" onClick={add}>Crear una plantilla</button>
        </div>
      ) : (
        <>
          <section className="templates" aria-label="Tus plantillas">
            {own.map(({ plan, detail, week }) => <TemplateButton key={plan.id} name={plan.name} detail={detail} week={week} draft={plan.is_draft} onClick={() => open(plan)} onHold={() => setHeld(plan)} />)}
          </section>
          <p className="muted tpl-help">Mantén pulsada una plantilla para duplicarla o eliminarla.</p>
        </>
      ))}

      {templates && adding && (
        <Sheet title="Plantilla nueva" onClose={() => setAdding(false)}>
          {error && <p role="alert" className="error">{error}</p>}
          <div className="templates">
            {[...TEMPLATES].sort((a, b) => Number(a.week.length > 0) - Number(b.week.length > 0)).map((t) => (
              <TemplateButton key={t.name} name={t.name} detail={t.detail} week={t.week} disabled={busy}
                onClick={() => make(() => createFromSpec(templatePlan(t), null, today, true), 'No se pudo crear la plantilla')} />
            ))}
          </div>
        </Sheet>
      )}
      {held && (
        <Sheet title={held.name} onClose={() => setHeld(null)}>
          <div className="sheet-actions">
            <button type="button" disabled={busy} onClick={() => { const { id } = held; setHeld(null); make(() => copyPlan(id, {}), 'No se pudo duplicar la plantilla') }}>Duplicar</button>
            <button type="button" className="secondary danger" disabled={busy} onClick={() => void remove(held)}>Eliminar</button>
          </div>
        </Sheet>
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
          {!several.gone && (
            <div className="sheet-actions">
              <button type="button" onClick={() => { setSeveral(null); give(several.id) }}>Añadir plan</button>
            </div>
          )}
        </Sheet>
      )}
      {assigning && (
        <AssignSheet data={data} me={me} today={today} people={assigning} onAssigned={(to) => { setSaid(to); return onChange() }}
          onClose={() => { setAssigning(null); if (person) void navigate('/entreno?tab=planes', { replace: true }) }} />
      )}
    </>
  )
}
