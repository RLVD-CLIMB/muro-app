import { useState } from 'react'
import { useNavigate } from 'react-router'
import { lastEnd, overlaps, startOn, type Start } from '../lib/assign.ts'
import { TEMPLATES } from '../lib/onboarding.ts'
import { addDays, mondayOf, shortDate, weekdayOf, WEEKDAYS } from '../lib/training.ts'
import { Sheet } from '../ui/Sheet.tsx'
import { assignPlan, type Source, type Target } from './assignPlan.ts'
import { TemplateButton, useOwnTemplates, usePlanBlocks } from './TemplateButton.tsx'
import { plansFor, type TrainingData } from './TrainingPage.tsx'
import { activeClients } from './useCoachBoard.ts'

const chipDate = (d: string) => `${WEEKDAYS[weekdayOf(d)]!.slice(0, 3)} ${shortDate(d)}`

/** Asignar un plan, se venga de donde se venga: lo que falte (el plan o las personas) es lo que pregunta. */
export function AssignSheet({ data, me, today, source, people, onClose, onAssigned }: {
  data: TrainingData; me: string; today: string; source?: Source; people?: string[]
  onClose: () => void
  /** Vuelve a leer los planes; recibe a quién se le ha asignado: «a Dani», «a 2 personas» */
  onAssigned: (to: string) => Promise<unknown>
}) {
  const navigate = useNavigate()
  const { blocks, failed: unread } = usePlanBlocks(data)
  const own = useOwnTemplates(data, me, blocks)
  const [chosen, setChosen] = useState<string[]>(people ?? [])
  const [picked, setPicked] = useState<Source>()
  const [choice, setChoice] = useState<Start>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const groups = data.groups.filter((g) => g.coach_id === me)
  const groupOf = (id: string) => groups.find((g) => g.members.includes(id))
  const isGroup = (id: string) => groups.some((g) => g.id === id)
  const name = (id: string) => id === me ? 'Yo' : isGroup(id) ? `Grupo ${groups.find((g) => g.id === id)!.name}` : data.names.get(id) ?? 'Miembro'
  const endOf = (id: string) => lastEnd(isGroup(id) ? data.plans.filter((p) => p.group_id === id) : plansFor(data, id), blocks ?? [])
  const ownEnd = (id: string) => lastEnd(data.plans.filter((p) => p.client_id === id), blocks ?? [])
  /** Hasta cuándo tiene plan; nada si no tiene o ya se le acabó */
  const until = (id: string) => { const end = endOf(id); return overlaps(end, today) ? end! : '' }
  const clients = activeClients(data, me).sort((a, b) => until(a).localeCompare(until(b)) || name(a).localeCompare(name(b), 'es'))
  const everyone = [...clients, ...groups.map((g) => g.id), me]

  const first = own.find((t) => t.week.length > 0) ?? own[0] // mejor no proponer una vacía
  const from: Source | undefined = source ?? picked ?? (first ? { plan: first.plan.id } : { template: TEMPLATES[0]! })
  const mine = source && 'plan' in source ? data.plans.find((p) => p.id === source.plan) : undefined
  const when: Start = choice ?? (chosen.some(until) ? 'acabar' : 'lunes')
  const start = (id: string) => startOn(when, endOf(id), today)
  const next = addDays(mondayOf(today), 7)

  // Con el plan del grupo en marcha, o si se le da ahora, no puede seguir en él: vería los dos
  const leaves = (id: string) => { const g = groupOf(id); return g && (chosen.includes(g.id) || overlaps(endOf(g.id), start(id))) ? g : undefined }
  const twice = (id: string, end: string | null, at: string) => overlaps(end, at) ? [`${id === me ? 'Tendrías' : `${name(id)} tendría`} dos planes hasta el ${shortDate(end!)}.`] : []
  const warnings = [...new Set(chosen.flatMap((id) => {
    if (isGroup(id)) return [...twice(id, endOf(id), start(id)), ...groups.find((g) => g.id === id)!.members.filter((m) => !chosen.includes(m)).flatMap((m) => twice(m, ownEnd(m), start(id)))]
    const g = leaves(id)
    return [...twice(id, id === me ? endOf(id) : ownEnd(id), start(id)), ...(g ? [`${name(id)} saldrá hoy de ${name(g.id)} y empezará el ${shortDate(start(id))}.`] : [])]
  }))]

  const label = (ids: string[]) => ids.length === 1 ? (ids[0] === me ? 'a mí' : `a ${name(ids[0]!)}`) : ids.some(isGroup) ? `a los ${ids.length}` : `a ${ids.length} personas`
  const targetOf = (id: string): Target => isGroup(id) ? { group: id } : { client: id, ...(leaves(id) && { leaves: leaves(id)!.id }) }
  async function assign(ids: string[]) {
    setBusy(true)
    setError(null)
    // Los grupos antes que las personas, por si alguien sale de uno de ellos
    const order = [...ids].sort((a, b) => Number(isGroup(b)) - Number(isGroup(a)))
    const { done, failed } = await assignPlan(from!, order.map((id) => ({ target: targetOf(id), start: start(id) })), today)
    const idsOf = (list: Target[]) => list.map((t) => ('group' in t ? t.group : t.client))
    if (done.length) await onAssigned(label(idsOf(done))).catch(() => {}) // asignado está: solo no se ha podido volver a leer
    setBusy(false)
    if (failed.length === 0) return onClose()
    setChosen(idsOf(failed))
    setError(`No se pudo con ${idsOf(failed).map(name).join(', ')}.${done.length ? ' El resto ya lo tiene.' : ''} Prueba otra vez.`)
  }

  const title = source ? `Asignar «${mine?.name ?? ('template' in source ? source.template.name : 'plan')}»` : people ? `Asignar un plan ${label(people)}` : 'Asignar un plan'
  const alone = source && !people && clients.length === 0 && groups.length === 0
  const failure = error ?? (unread ? 'No se pudieron leer los planes de tus clientes' : null)

  return (
    <Sheet title={title} onClose={onClose}>
      {failure && <p role="alert" className="error">{failure}</p>}
      {alone ? (
        <>
          <p className="muted">Aún no tienes clientes. Invita a alguien o úsalo tú.</p>
          <div className="sheet-actions">
            <button type="button" onClick={() => navigate('/entreno?tab=clientes', { state: { invitar: true } })}>Invitar a un cliente</button>
            <button type="button" className="secondary" disabled={busy || !blocks} onClick={() => void assign([me])}>Usarlo yo</button>
          </div>
        </>
      ) : (
        <>
          {!people && (
            <>
              <p className="muted">Cada uno recibe su copia. {mine && (mine.client_id || mine.group_id) ? 'Este plan' : 'La plantilla'} no cambia.</p>
              {!blocks && !unread && <p className="muted" aria-busy="true">Cargando…</p>}
              {blocks && <ul className="cl-list selecting" aria-label="Para quién">
                {everyone.map((id) => (
                  <li key={id}>
                    <button type="button" className="cl-row" aria-pressed={chosen.includes(id)} disabled={busy}
                      onClick={() => setChosen((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]))}>
                      <span className="av" aria-hidden="true" />
                      <span className="who">
                        <strong>{name(id)}</strong>
                        <small>{isGroup(id)
                          ? `${groups.find((g) => g.id === id)!.members.length === 1 ? '1 persona' : `${groups.find((g) => g.id === id)!.members.length} personas`} · ${until(id) ? `hasta el ${shortDate(until(id))}` : 'sin plan'}`
                          : until(id) ? `Con plan hasta el ${shortDate(until(id))}` : 'Sin plan'}</small>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>}
            </>
          )}
          {!source && (
            <div className="templates elegir" role="group" aria-label="Qué plan">
              {own.map(({ plan, detail, week }) => (
                <TemplateButton key={plan.id} name={plan.name} detail={detail} week={week} disabled={busy} pressed={'plan' in from && from.plan === plan.id} onClick={() => setPicked({ plan: plan.id })} />
              ))}
              {TEMPLATES.map((t) => (
                <TemplateButton key={t.name} name={t.name} detail={t.detail} week={t.week} disabled={busy} pressed={'template' in from && from.template === t} onClick={() => setPicked({ template: t })} />
              ))}
            </div>
          )}
          <h3 className="fieldlbl" id="empieza">Empieza</h3>
          <div className="chips44" role="group" aria-labelledby="empieza">
            {(people ?? everyone).some(until) && <button type="button" aria-pressed={when === 'acabar'} onClick={() => setChoice('acabar')}>Al acabar su plan</button>}
            <button type="button" aria-pressed={when === 'lunes'} onClick={() => setChoice('lunes')}>{chipDate(next)}</button>
            <label className="date-chip" data-on={typeof when === 'object' || undefined}>{typeof when === 'object' ? chipDate(startOn(when, null, today)) : 'Otra fecha'}
              <input type="date" aria-label="Otra fecha" min={mondayOf(today)} value={typeof when === 'object' ? when.date : ''}
                onClick={(e) => e.currentTarget.showPicker?.()} onChange={(e) => e.target.value && setChoice({ date: e.target.value })} />
            </label>
          </div>
          <div className="sheet-actions">
            {warnings.length > 0 && <p className="warn" role="status">{warnings.map((w) => <span key={w}>{w}</span>)}</p>}
            <button type="button" disabled={busy || !blocks || chosen.length === 0} onClick={() => void assign(chosen)}>
              {busy ? 'Asignando…' : chosen.length === 0 ? 'Asignar' : chosen.length === 1 && chosen[0] === me ? 'Asignármelo' : `Asignar ${label(chosen)}`}
            </button>
          </div>
        </>
      )}
    </Sheet>
  )
}
