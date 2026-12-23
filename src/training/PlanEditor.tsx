import { TrainingBar } from '../ui/TabBar.tsx'
import { COACH_TABS } from './TrainingPage.tsx'
import { BackLink } from '../ui/BackLink.tsx'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import { listMembers } from '../data/members.ts'
import {
  copyPlan, deleteBlock, deletePlan, deleteSession, getPlan, listExercises, listGroups, listLinks, removeFromGroup, saveBlock, savePlan, saveSession,
  type Exercise, type Group, type PlanDetail,
} from '../data/training.ts'
import { addDays, BLOCK_GOALS, mondayOf, type PlanBlock, kindLabel, phaseOf, planEnd, sessionLine, shortDate, todayLocal, WEEKDAYS } from '../lib/training.ts'
import { MenuSelect } from '../ui/MenuSelect.tsx'
import { useBackable } from '../ui/useBackable.ts'
import { AddSession } from './AddSession.tsx'
import { copySession, nextSpot, retouchWeek } from './editWeek.ts'
import { Sheet } from '../ui/Sheet.tsx'
import { KindIcon, kindProps } from './kinds.tsx'
import { SessionEditor } from './SessionEditor.tsx'
import { ask } from '../ui/ask.ts'

type Targets = { clients: { id: string; name: string }[]; groups: Group[] }
/** Destino en el menú: '' plantilla, 'c:<id>' cliente (o uno mismo), 'g:<id>' grupo */
const targetOf = (p: { client_id: string | null; group_id: string | null }) => (p.client_id ? `c:${p.client_id}` : p.group_id ? `g:${p.group_id}` : '')
const fromTarget = (t: string) => ({ client_id: t.startsWith('c:') ? t.slice(2) : null, group_id: t.startsWith('g:') ? t.slice(2) : null })

/** Editor de un plan: datos, línea de tiempo de bloques de entrenamiento y semana tipo con sus retoques. */
export function PlanEditor({ today = todayLocal() }: { today?: string }) {
  const { id = 'nuevo' } = useParams()
  const { profile } = useAuth()
  const me = profile!.id
  const coach = Boolean(profile!.is_coach)
  const navigate = useNavigate()
  const [detail, setDetail] = useState<PlanDetail | null | undefined>(id === 'nuevo' ? null : undefined)
  const [exercises, setExercises] = useState<Exercise[]>([])
  const [targets, setTargets] = useState<Targets>({ clients: [], groups: [] })
  const [form, setForm] = useState({ name: '', start_date: addDays(mondayOf(today), 7), target: coach ? '' : `c:${me}` })
  const [panel, setPanel] = useState<'menu' | 'fase' | null>(null)
  const [saved, setSaved] = useState(false)
  const [blockId, setBlockId] = useState<string>()
  const [week, setWeek] = useState<number | null>(null)
  const [adding, setAdding] = useState<number | null>(null) // el día al que se añade una sesión
  const [openId, openSession] = useBackable('sesion')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const show = (d: PlanDetail | null) => {
    setDetail(d)
    if (d) setForm({ name: d.plan.name, start_date: d.plan.start_date, target: targetOf(d.plan) })
  }
  const reload = async () => { if (id !== 'nuevo') show(await getPlan(id)) }

  useEffect(() => {
    if (id !== 'nuevo') getPlan(id).then(show).catch(() => setError('No se pudo cargar el plan'))
    listExercises().then(setExercises).catch(() => {})
    Promise.all([listLinks(), listGroups(), listMembers()]).then(([links, groups, members]) => {
      const names = new Map(members.map((m) => [m.id, m.name]))
      const clients = links.filter((l) => l.coach_id === me && l.status === 'activo').map((l) => ({ id: l.client_id, name: names.get(l.client_id) ?? 'Cliente' }))
      setTargets({ clients, groups: groups.filter((g) => g.coach_id === me) })
    }).catch(() => {})
  }, [id, me])

  // Si la sesión abierta ya no está (se ha borrado), se vuelve al plan
  const open = detail?.sessions.find((s) => s.id === openId)
  const gone = Boolean(detail && openId && !open)
  useEffect(() => { if (gone) openSession(null) }, [gone]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!profile!.is_coach && !profile!.is_self_coached) return <Navigate to="/entreno" replace />

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await action()
      await reload()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Algo ha fallado')
    } finally {
      setBusy(false)
    }
  }

  const targetOptions = [
    ...(coach ? [{ value: '', label: 'Plantilla (sin asignar)' }] : []),
    { value: `c:${me}`, label: 'Para mí' },
    ...(coach ? targets.clients.map((c) => ({ value: `c:${c.id}`, label: c.name })) : []),
    ...(coach ? targets.groups.map((g) => ({ value: `g:${g.id}`, label: `Grupo ${g.name}` })) : []),
  ]

  function submitPlan(e: FormEvent) {
    e.preventDefault()
    if (!form.name.trim()) return setError('Ponle nombre al plan')
    run(async () => {
      const saved = await savePlan({ name: form.name, start_date: form.start_date, ...fromTarget(form.target) }, detail?.plan.id)
      if (!detail) navigate(`/entreno/planes/${saved.id}`, { replace: true })
    })
  }

  const planForm = (
    <form className="card sheet-form" onSubmit={submitPlan} aria-label="Datos del plan">
      <label>Nombre<input maxLength={60} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
      <label>Empieza la semana del
        <input type="date" value={form.start_date} onChange={(e) => e.target.value && setForm({ ...form, start_date: mondayOf(e.target.value) })} />
      </label>
      <label>Para
        <MenuSelect label="Para" chosen={[form.target]} options={targetOptions} onChange={([t]) => setForm({ ...form, target: t ?? '' })} />
      </label>
      <button type="submit" disabled={busy}>{detail ? 'Guardar datos' : 'Crear plan'}</button>
    </form>
  )

  if (detail === undefined && !error) return <main className="narrow"><p className="muted" aria-busy="true">Cargando…</p></main>
  if (!detail) {
    return (
      <main className="narrow">
        <p><Link to="/entreno">← Entreno</Link></p>
        <h1>Nuevo plan</h1>
        {error && <p role="alert" className="error">{error}</p>}
        {planForm}
      </main>
    )
  }

  const { plan, blocks, sessions } = detail
  const block = blocks.find((b) => b.id === blockId) ?? blocks[0]
  const totalWeeks = blocks.reduce((n, b) => n + b.weeks, 0)
  const custom = block && week !== null && block.custom_weeks.includes(week)
  const shownSessions = block ? sessions.filter((s) => s.block_id === block.id && s.week === (custom ? week : null)) : []
  const group = plan.group_id ? targets.groups.find((g) => g.id === plan.group_id) : undefined

  const addBlock = () => run(async () => {
    const b = await saveBlock({ plan_id: plan.id, position: (blocks.at(-1)?.position ?? -1) + 1, name: `Bloque ${blocks.length + 1}`, goal: 'base', weeks: 4 })
    setBlockId(b.id)
    setWeek(null)
  })
  const moveBlock = (b: PlanBlock, by: number) => run(async () => {
    const other = blocks[blocks.indexOf(b) + by]
    if (!other) return
    await saveBlock({ position: other.position }, b.id)
    await saveBlock({ position: b.position }, other.id)
  })
  // Retocar una semana: copia la semana tipo para cambiarla solo ahí
  const retouch = (b: PlanBlock, n: number) => run(async () => { await retouchWeek(detail, b, n) })
  const unretouch = (b: PlanBlock, n: number) => run(async () => {
    for (const s of sessions.filter((x) => x.block_id === b.id && x.week === n)) await deleteSession(s.id)
    await saveBlock({ custom_weeks: b.custom_weeks.filter((w) => w !== n) }, b.id)
  })

  /** Una sesión más en un día: copia de otra del plan o nueva, que se abre para llenarla. */
  const addSession = async (weekday: number, from: PlanDetail['sessions'][number] | null) => {
    let created = ''
    const place = { weekday, position: nextSpot(detail, block!.id, custom ? week : null, weekday) }
    await run(async () => {
      if (from) await copySession(detail, { ...from, ...place }, block!.id, custom ? week : null)
      else created = (await saveSession({ block_id: block!.id, week: custom ? week : null, ...place, kind: 'gimnasio', title: 'Gimnasio', notes: '' })).id
      setAdding(null)
    })
    if (created) openSession(created)
  }

  /** Cambiar un dato del plan lo guarda al momento. */
  const change = (patch: Partial<typeof form>) => {
    const next = { ...form, ...patch }
    setForm(next)
    setSaved(false)
    if (!next.name.trim()) return
    run(async () => {
      await savePlan({ name: next.name.trim(), start_date: next.start_date, ...fromTarget(next.target) }, plan.id)
      setSaved(true)
    })
  }

  const bar = coach && <TrainingBar items={COACH_TABS} current="planes" onChange={(t) => navigate(`/entreno?tab=${t}`)} />
  if (open) {
    return (
      <main className="narrow training">
        <SessionEditor key={open.id} detail={detail} block={blocks.find((b) => b.id === open.block_id)!} sessionId={open.id} me={me} exercises={exercises}
          person={plan.client_id ? { id: plan.client_id, name: plan.client_id === me ? null : targets.clients.find((c) => c.id === plan.client_id)?.name ?? 'Tu cliente' } : null}
          onBack={() => openSession(null)} onExercise={(x) => setExercises((l) => [...l, x])} onChanged={reload} />
        {bar}
      </main>
    )
  }

  return (
    <main className="narrow training plan-editor">
      <div className="nav-top">
        <BackLink to="/entreno?tab=planes" label="Planes" />
        <button type="button" className="icon-btn" aria-label="Más opciones del plan" onClick={() => setPanel('menu')}>⋯</button>
      </div>
      <h1>{plan.name}</h1>
      <p className="saved" role="status">{busy ? 'Guardando…' : saved || !error ? '✓ Guardado' : 'Sin guardar'}</p>
      {error && <p role="alert" className="error">{error}</p>}
      <div className="for-row">
        <span>Para</span>
        <MenuSelect label="Para" chosen={[form.target]} options={targetOptions} onChange={([t]) => change({ target: t ?? '' })} />
        <span>desde</span>
        <label className="date-chip">{shortDate(form.start_date)}
          <input type="date" aria-label="Empieza la semana del" value={form.start_date} onChange={(e) => e.target.value && change({ start_date: mondayOf(e.target.value) })} />
        </label>
      </div>

      <section className="card" aria-labelledby="linea-titulo">
        <h2 id="linea-titulo">Fases</h2>
        <p className="muted">
          {totalWeeks} {totalWeeks === 1 ? 'semana' : 'semanas'}{totalWeeks > 0 && ` · del ${shortDate(mondayOf(plan.start_date), true)} al ${shortDate(planEnd(plan, blocks), true)}`}
        </p>
        <div className="phasebar">
          <div role="list" aria-label="Línea de tiempo">
            {blocks.map((b) => (
              <button key={b.id} type="button" role="listitem" aria-pressed={b.id === block?.id} data-fase={phaseOf(b.goal)}
                style={{ flexGrow: b.weeks }} onClick={() => { setBlockId(b.id); setWeek(null) }}>
                {b.name}<small>{b.weeks} sem</small>
              </button>
            ))}
          </div>
          <button type="button" className="add" aria-label="Añadir bloque de entrenamiento" disabled={busy} onClick={addBlock}>+</button>
        </div>

        {block && (
          <div role="group" aria-label={`Bloque ${block.name}`}>
            <div className="title-row">
              <h3>{`${block.name} · ${block.weeks} ${block.weeks === 1 ? 'semana' : 'semanas'}`}</h3>
              <button type="button" className="link" aria-label="Editar fase" onClick={() => setPanel('fase')}>✎ Editar</button>
            </div>
            <div className="scroll-chips" role="group" aria-label="Semana">
              <button type="button" aria-pressed={week === null} onClick={() => setWeek(null)}>Semana tipo</button>
              {Array.from({ length: block.weeks }, (_, i) => i + 1).map((n) => (
                <button key={n} type="button" aria-pressed={week === n} onClick={() => setWeek(n)}
                  aria-label={`Semana ${n}${block.custom_weeks.includes(n) ? ', retocada' : ''}`}>Semana {n}{block.custom_weeks.includes(n) && ' •'}</button>
              ))}
            </div>
            {week !== null && !custom && (
              <p className="muted">La semana {week} sigue la semana tipo.{' '}
                <button type="button" className="link" disabled={busy} onClick={() => retouch(block, week)}>Retocar esta semana</button></p>
            )}
            {custom && (
              <p className="muted">Semana {week} retocada.{' '}
                <button type="button" className="link" disabled={busy} onClick={() => unretouch(block, week!)}>Volver a la semana tipo</button></p>
            )}
            {(week === null || custom) && (
              <ul className="daylist" aria-label="Días">
                {WEEKDAYS.map((day, wd) => {
                  const on = shownSessions.filter((s) => s.weekday === wd)
                  return (
                    <li key={day}>
                      <span aria-label={day}>{day === 'Miércoles' ? 'X' : day[0]}</span>
                      <div>
                        {on.map((s) => (
                          <button key={s.id} type="button" title={kindLabel(s.kind)} onClick={() => openSession(s.id)}>
                            <span className="ex-thumb" {...kindProps(s.kind)} aria-hidden="true"><KindIcon kind={s.kind} /></span>
                            <span className="dos"><b>{s.title}</b><small>{sessionLine(detail.exercises.filter((e) => e.session_id === s.id))}</small></span>
                          </button>
                        ))}
                        {on.length === 0 && <small className="muted">Descanso</small>}
                      </div>
                      <button type="button" className="add" aria-label={`Añadir al ${day.toLowerCase()}`} disabled={busy}
                        onClick={() => (sessions.length ? setAdding(wd) : void addSession(wd, null))}>+</button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        )}
      </section>

      <div className="dual-actions">
        {group && group.members.length > 0 && (
          <MenuSelect label="Personalizar para" text="Personalizar para…" chosen={[]}
            options={group.members.map((c) => ({ value: c, label: targets.clients.find((x) => x.id === c)?.name ?? 'Cliente' }))}
            onChange={([c]) => c && run(async () => {
              const copy = await copyPlan(plan.id, { client: c })
              await removeFromGroup(group.id, c) // si no, vería el plan del grupo y su copia
              navigate(`/entreno/planes/${copy}`)
            })} />
        )}
        {coach && (
          <MenuSelect label="Asignar una copia a" text="Asignar a…" chosen={[]}
            options={targetOptions.filter((o) => o.value)} onChange={([t]) => t && run(async () => {
              const to = fromTarget(t)
              navigate(`/entreno/planes/${await copyPlan(plan.id, { client: to.client_id ?? undefined, group: to.group_id ?? undefined })}`)
            })} />
        )}
      </div>
      {group && <p className="muted">Un plan de grupo es el mismo para todos: lo que cambies llega a todos. «Personalizar» hace una copia solo para esa persona y la saca del grupo.</p>}

      {panel === 'menu' && (
        <Sheet title={plan.name} onClose={() => setPanel(null)}>
          <form className="new-folder" onSubmit={(e) => { e.preventDefault(); change({}); setPanel(null) }}>
            <input aria-label="Nombre del plan" maxLength={60} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <button type="submit" disabled={busy}>Cambiar nombre</button>
          </form>
          <div className="choices">
            <button type="button" className="secondary" disabled={busy} onClick={() => run(async () => {
              setPanel(null)
              navigate(`/entreno/planes/${await copyPlan(plan.id, coach ? {} : { client: me })}`)
            })}>Duplicar plan</button>
            <button type="button" className="secondary danger" disabled={busy}
              onClick={async () => { if (await ask(`¿Borrar el plan «${plan.name}»?`, 'Borrar plan')) void run(async () => { await deletePlan(plan.id); navigate('/entreno?tab=planes', { replace: true }) }) }}>
              Borrar plan…
            </button>
          </div>
        </Sheet>
      )}
      {panel === 'fase' && block && (
        <Sheet title={`Fase «${block.name}»`} onClose={() => setPanel(null)}>
          <BlockForm key={block.id} block={block} busy={busy} onSave={(v) => run(async () => {
            setPanel(null)
            await saveBlock(v, block.id)
            if (v.weeks! < block.weeks) {
              for (const s of sessions.filter((x) => x.block_id === block.id && x.week !== null && x.week > v.weeks!)) await deleteSession(s.id)
            }
          })} />
          <div className="row-buttons">
            <button type="button" className="link" disabled={busy || blocks[0] === block} onClick={() => moveBlock(block, -1)}>← Mover antes</button>
            <button type="button" className="link" disabled={busy || blocks.at(-1) === block} onClick={() => moveBlock(block, 1)}>Mover después →</button>
          </div>
          <div className="sheet-actions">
            <button type="button" className="link danger" disabled={busy}
              onClick={async () => { if (await ask(`¿Borrar el bloque de entrenamiento «${block.name}» y sus sesiones?`, 'Borrar fase')) { setPanel(null); run(() => deleteBlock(block.id)) } }}>Quitar esta fase</button>
          </div>
        </Sheet>
      )}

      {adding !== null && block && (
        <AddSession detail={detail} block={block} week={custom ? week : null} weekday={adding} busy={busy}
          onCopy={(s) => void addSession(adding, s)} onNew={() => void addSession(adding, null)} onClose={() => setAdding(null)} />
      )}
      {bar}
    </main>
  )
}

function BlockForm({ block, busy, onSave }: { block: PlanBlock; busy: boolean; onSave: (v: Partial<PlanBlock>) => void }) {
  const [v, setV] = useState({ name: block.name, goal: block.goal, weeks: String(block.weeks) })
  // El nombre sigue al objetivo mientras no lo haya puesto el entrenador
  const auto = (name: string) => /^Bloque \d+$/.test(name) || Object.values<string>(BLOCK_GOALS).includes(name)
  return (
    <form className="sheet-form" onSubmit={(e) => {
      e.preventDefault()
      const weeks = Number(v.weeks)
      if (v.name.trim()) onSave({ name: v.name.trim(), goal: v.goal, weeks, custom_weeks: block.custom_weeks.filter((w) => w <= weeks) })
    }}>
      <label>Nombre<input required maxLength={40} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></label>
      <label>Objetivo
        <MenuSelect label="Objetivo" chosen={[v.goal]} options={Object.entries(BLOCK_GOALS).map(([value, label]) => ({ value, label }))}
          onChange={([g]) => setV({ ...v, goal: g!, name: auto(v.name) ? BLOCK_GOALS[g as keyof typeof BLOCK_GOALS] : v.name })} />
      </label>
      <label>Semanas
        <input type="number" inputMode="numeric" required min={1} max={52} step={1} value={v.weeks} onChange={(e) => setV({ ...v, weeks: e.target.value })} />
      </label>
      <button type="submit" disabled={busy}>Guardar</button>
    </form>
  )
}
