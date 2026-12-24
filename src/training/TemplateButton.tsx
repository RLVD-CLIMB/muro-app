import { useEffect, useState } from 'react'
import { listPlanBlocks, listWeekKinds } from '../data/training.ts'
import type { BlockOf } from '../lib/assign.ts'
import { useLongPress } from '../ui/useLongPress.ts'
import type { TrainingData } from './TrainingPage.tsx'

type Week = [number, string][]

/** Una plantilla con su semana dibujada. Con `onHold`, mantenerla pulsada abre sus opciones. */
export function TemplateButton({ name, detail, week, draft, pressed, disabled, onClick, onHold }: {
  name: string; detail: string; week: Week; draft?: boolean; pressed?: boolean; disabled?: boolean; onClick: () => void; onHold?: () => void
}) {
  const hold = useLongPress(() => onHold?.())
  const button = (
    <button type="button" aria-pressed={pressed} disabled={disabled} onClick={onClick} {...(onHold && { ...hold, className: 'pulsable' })}>
      <span><strong>{name}{draft && <em className="tag">Borrador</em>}</strong><small>{detail}</small></span>
      <span className="mini7" aria-hidden="true">{[0, 1, 2, 3, 4, 5, 6].map((d) => <i key={d} data-tipo={week.find(([w]) => w === d)?.[1]} />)}</span>
    </button>
  )
  if (!onHold) return button
  // Quien usa teclado o lector no puede mantener pulsado: este botón solo se ve con el foco
  return <div className="tpl">{button}<button type="button" className="tpl-op" aria-label={`Opciones de ${name}`} onClick={onHold}>⋯</button></div>
}

/** Las fases de todos los planes; `failed` si no se pudieron leer. Se vuelven a leer al cambiar los planes. */
export function usePlanBlocks(data: TrainingData) {
  const [blocks, setBlocks] = useState<BlockOf[]>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let alive = true
    listPlanBlocks().then((b) => { if (alive) { setBlocks(b); setFailed(false) } }).catch(() => { if (alive) setFailed(true) })
    return () => { alive = false }
  }, [data])
  return { blocks, failed }
}

/** Tus plantillas (los planes sin persona) con lo que duran y la semana de su primera fase. */
export function useOwnTemplates(data: TrainingData, me: string, blocks: BlockOf[] | undefined) {
  const [kinds, setKinds] = useState<Awaited<ReturnType<typeof listWeekKinds>>>([])
  const phases = (id: string) => blocks?.filter((b) => b.plan_id === id) ?? []
  const plans = data.plans.filter((p) => p.owner_id === me && !p.client_id && !p.group_id).sort((a, b) => a.name.localeCompare(b.name, 'es'))
  const firsts = plans.flatMap((p) => phases(p.id)[0]?.id ?? [])
  const key = firsts.join()
  // Si no se puede leer, la plantilla sale sin dibujo: no impide usarla
  useEffect(() => { listWeekKinds(firsts).then(setKinds).catch(() => {}) }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  return plans.map((plan) => {
    const list = phases(plan.id), weeks = list.reduce((n, b) => n + b.weeks, 0)
    const week: Week = kinds.filter((k) => k.week === null && k.block_id === list[0]?.id).map((k) => [k.weekday, k.kind])
    const days = new Set(week.map(([d]) => d)).size
    return { plan, week, detail: `${weeks === 1 ? '1 semana' : `${weeks} semanas`} · ${days === 0 ? 'sin sesiones' : days === 1 ? '1 día' : `${days} días`}` }
  })
}
