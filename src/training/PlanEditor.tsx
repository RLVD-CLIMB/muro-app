import { TrainingBar } from '../ui/TabBar.tsx'
import { COACH_TABS, loadTrainingData, type TrainingData } from './TrainingPage.tsx'
import { BackLink } from '../ui/BackLink.tsx'
import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { Navigate, useHref, useNavigate, useParams } from 'react-router'
import { useAuth } from '../auth/AuthProvider.tsx'
import {
  copyPlan, deleteBlock, deletePlan, deleteSession, getPlan, listExercises, saveBlock, savePlan, saveSession, type Exercise, type PlanDetail,
} from '../data/training.ts'
import { BLOCK_GOALS, mondayOf, type PlanBlock, kindLabel, colorOf, nextColor, planEnd, sessionLine, shortDate, todayLocal, WEEKDAYS } from '../lib/training.ts'
import { MenuSelect } from '../ui/MenuSelect.tsx'
import { useBackable } from '../ui/useBackable.ts'
import { useUp } from '../ui/trail.ts'
import { AddSession } from './AddSession.tsx'
import { AssignSheet } from './AssignSheet.tsx'
import { ClientView } from './ClientView.tsx'
import { copySession, nextSpot, retouchWeek } from './editWeek.ts'
import { Sheet } from '../ui/Sheet.tsx'
import { Icon } from './icons.tsx'
import { ColorPicker, KindIcon, kindProps, phaseProps } from './kinds.tsx'
import { SessionEditor } from './SessionEditor.tsx'
import { ask } from '../ui/ask.ts'

/** Editor de un plan: datos, línea de tiempo de fases y semana tipo con sus retoques. */
export function PlanEditor({ today = todayLocal() }: { today?: string }) {
  const { id = '' } = useParams()
  const { profile } = useAuth()
  const me = profile!.id
  const coach = Boolean(profile!.is_coach)
  const navigate = useNavigate()
  const [detail, setDetail] = useState<PlanDetail | null>()
  const [exercises, setExercises] = useState<Exercise[]>([])
  const [data, setData] = useState<TrainingData>()
  const [form, setForm] = useState({ name: '', start_date: '' })
  const [panel, setPanel] = useState<'menu' | 'fase' | 'asignar' | null>(null)
  const [said, setSaid] = useState<string | null>(null) // lo último que se ha hecho, si no es guardar
  const [blockId, setBlockId] = useState<string>()
  const [week, setWeek] = useState<number | null>(null)
  const [adding, setAdding] = useState<number | null>(null) // el día al que se añade una sesión
  const [openId, openSession] = useBackable('sesion')
  const [seen, see] = useBackable('ver') // cómo lo ve el cliente: 'plan' o una sesión
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const up = useUp()
  const base = useHref('/')
  // Un borrador pone una entrada de historial de guarda: si «atrás» se la lleva, se pregunta
  const draft = Boolean(detail?.plan.is_draft && detail.plan.id === id)
  const [guard, setGuard] = useBackable('borrador')
  const armed = useRef<'no' | 'poniendo' | 'puesta'>('no')
  const [leaving, setLeaving] = useState<{ to?: string } | null>(null) // preguntando; sin `to`, a la lista
  const [leaveError, setLeaveError] = useState<string | null>(null)

  const show = (d: PlanDetail | null) => {
    setDetail(d)
    if (d) setForm({ name: d.plan.name, start_date: d.plan.start_date })
  }
  const reload = async () => show(await getPlan(id))
  const readData = () => loadTrainingData().then(setData)

  useEffect(() => {
    getPlan(id).then(show).catch(() => setError('No se pudo cargar el plan'))
    listExercises().then(setExercises).catch(() => {})
    loadTrainingData().then(setData).catch(() => {}) // sin ella solo faltan los nombres
  }, [id])

  // Si la sesión abierta ya no está (se ha borrado), se vuelve al plan
  const open = detail?.sessions.find((s) => s.id === openId)
  const gone = Boolean(detail && openId && !open)
  useEffect(() => { if (gone) openSession(null) }, [gone]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (guard) {
      armed.current = 'puesta'
      // Ya no es borrador (se ha asignado): la guarda sobra
      if (!draft && detail?.plan.id === id && !openId && !seen) setGuard(null)
    } else if (armed.current === 'puesta') {
      armed.current = 'no'
      // El gesto solo se sabe por el historial
      if (draft) setLeaving({}) // eslint-disable-line react-hooks/set-state-in-effect
    } else if (draft && armed.current === 'no') {
      armed.current = 'poniendo'
      setGuard('1')
    }
  }, [draft, guard, openId, seen]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!profile!.is_coach && !profile!.is_self_coached) return <Navigate to="/entreno" replace />

  async function run(action: () => Promise<void>, done: string | null = null) {
    setBusy(true)
    setError(null)
    setSaid(null)
    try {
      await action()
      await reload()
      setSaid(done)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Algo ha fallado')
    } finally {
      setBusy(false)
    }
  }

  if (detail === undefined && !error) return <main className="narrow"><p className="muted" aria-busy="true">Cargando…</p></main>
  if (!detail) {
    return (
      <main className="narrow training">
        <div className="nav-top"><BackLink to="/entreno?tab=planes" label="Planes" /></div>
        <p role={error ? 'alert' : undefined} className={error ? 'error' : 'muted'}>{error ?? 'Este plan ya no existe.'}</p>
      </main>
    )
  }

  const { plan, blocks, sessions } = detail
  const block = blocks.find((b) => b.id === blockId) ?? blocks[0]
  const totalWeeks = blocks.reduce((n, b) => n + b.weeks, 0)
  const custom = block && week !== null && block.custom_weeks.includes(week)
  const follows = week !== null && !custom
  // Dónde sale este plan en la lista
  const list = `/entreno?tab=planes${coach && !plan.client_id && !plan.group_id ? '&ver=plantillas' : ''}`
  const shownSessions = block ? sessions.filter((s) => s.block_id === block.id && s.week === (custom ? week : null)) : []
  const name = plan.client_id && plan.client_id !== me ? data?.names.get(plan.client_id) ?? 'Tu cliente' : null
  const who = plan.group_id ? `Grupo ${data?.groups.find((g) => g.id === plan.group_id)?.name ?? ''}`.trim() : plan.client_id === me ? 'mí' : name

  const addBlock = async () => {
    let created = false
    await run(async () => {
      const b = await saveBlock({ plan_id: plan.id, position: (blocks.at(-1)?.position ?? -1) + 1, name: `Fase ${blocks.length + 1}`, goal: 'base', weeks: 4, color: nextColor(blocks) })
      setBlockId(b.id)
      setWeek(null)
      created = true
    })
    if (created) setPanel('fase')
  }
  const moveBlock = (b: PlanBlock, by: number) => run(async () => {
    const other = blocks[blocks.indexOf(b) + by]
    if (!other) return
    await saveBlock({ position: other.position }, b.id)
    await saveBlock({ position: b.position }, other.id)
  })
  // Retocar una semana: copia la semana tipo para cambiarla solo ahí
  const retouch = (b: PlanBlock, n: number) => run(async () => { await retouchWeek(detail, b, n) })
  /** Una semana que sigue la tipo se ve igual; para tocar uno de sus días hay que copiarla antes. */
  const onDay = async (then: () => void) => {
    if (!follows) return then()
    if (await ask(`La semana ${week} es igual que la semana tipo. ¿La cambias solo aquí?`, 'Retocar esta semana')) await retouch(block!, week)
  }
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
    if (!next.name.trim()) return
    run(async () => {
      await savePlan({ name: next.name.trim(), start_date: next.start_date, client_id: plan.client_id, group_id: plan.group_id }, plan.id)
    })
  }

  /** Salir del editor a `to`; un borrador pregunta antes. */
  const exit = (to: string) => {
    if (!draft) return up(to)
    setLeaveError(null)
    setLeaving({ to })
  }
  // La flecha y «Muro» son enlaces: se paran antes de que naveguen
  const onClickCapture = (e: MouseEvent) => {
    const href = draft && (e.target as Element).closest('a[href]:not([target])')?.getAttribute('href')
    if (!href || !href.startsWith(base)) return
    e.preventDefault()
    exit(`/${href.slice(base.length)}`)
  }
  const stay = () => {
    setLeaving(null)
    if (!guard) setGuard('1')
  }
  const finish = async (before?: () => Promise<unknown>) => {
    setBusy(true)
    setLeaveError(null)
    try {
      await before?.()
      setLeaving(null)
      up(leaving?.to ?? list) // se salta también la entrada de guarda
    } catch (e) {
      setLeaveError(e instanceof Error ? e.message : 'Algo ha fallado')
    }
    setBusy(false)
  }
  const keep = () => savePlan({ name: plan.name, start_date: plan.start_date, client_id: plan.client_id, group_id: plan.group_id, is_draft: false }, plan.id)
  const draftSheet = leaving && (
    <Sheet title="¿Guardas la plantilla?" onClose={() => { if (!busy) stay() }}>
      <p className="muted">«Descartar» la borra entera, con sus fases y sesiones.</p>
      {leaveError && <p role="alert" className="error">{leaveError}</p>}
      <div className="sheet-actions">
        <button type="button" disabled={busy} onClick={() => void finish(keep)}>Guardar plantilla</button>
        <button type="button" className="secondary" disabled={busy} onClick={() => void finish()}>Guardar como borrador</button>
        <button type="button" className="secondary danger" disabled={busy} onClick={() => void finish(() => deletePlan(plan.id))}>Descartar</button>
        <button type="button" className="link" disabled={busy} onClick={stay}>Seguir editando</button>
      </div>
    </Sheet>
  )

  const bar = coach && <TrainingBar items={COACH_TABS} current="planes" onChange={(t) => exit(`/entreno?tab=${t}`)} />
  // Un nombre largo no cabe en el botón
  const viewLabel = `Ver como ${name && name.length <= 7 ? name : 'cliente'}`
  if (seen) {
    return <ClientView plan={plan} person={plan.client_id ? { id: plan.client_id, name } : null} level={data?.levels.get(plan.client_id ?? '') ?? null}
      today={today} session={seen === 'plan' ? undefined : seen} onBack={() => see(null)} />
  }
  if (open) {
    return (
      <main className="narrow training" onClickCapture={onClickCapture}>
        <SessionEditor key={open.id} detail={detail} block={blocks.find((b) => b.id === open.block_id)!} sessionId={open.id} me={me} exercises={exercises}
          person={plan.client_id ? { id: plan.client_id, name } : null}
          onBack={() => openSession(null)} onExercise={(x) => setExercises((l) => [...l, x])} onChanged={reload} onView={coach ? () => see(open.id) : undefined} viewLabel={viewLabel} />
        {draftSheet}
        {bar}
      </main>
    )
  }

  return (
    <main className="narrow training plan-editor" onClickCapture={onClickCapture}>
      <div className="nav-top">
        <BackLink to={list} label="Planes" />
        <button type="button" className="icon-btn" aria-label="Más opciones del plan" onClick={() => setPanel('menu')}>⋯</button>
      </div>
      <h1>{plan.name}</h1>
      <p className="saved" role="status">{busy ? 'Guardando…' : error ? 'Sin guardar' : `✓ ${said ?? 'Guardado'}`}</p>
      {error && <p role="alert" className="error">{error}</p>}
      {who ? (
        <div className="for-row">
          <span>Para <b>{who}</b> desde el</span>
          <label className="date-chip">{shortDate(form.start_date)}
            <input type="date" aria-label="Empieza la semana del" value={form.start_date} onChange={(e) => e.target.value && change({ start_date: mondayOf(e.target.value) })} />
          </label>
        </div>
      ) : <p className="muted plantilla-de">{draft ? 'Borrador' : 'Plantilla'} · se asigna una copia a cada persona</p>}
      {coach && (
        <div className="par">
          <button type="button" className="secondary" onClick={() => see('plan')}><Icon name="ojo" />{viewLabel}</button>
          <button type="button" className={who ? 'secondary' : ''} disabled={!data} onClick={() => setPanel('asignar')}><Icon name="dar" />{who ? 'Asignar a otros' : 'Asignar'}</button>
        </div>
      )}

      <section className="card" aria-labelledby="linea-titulo">
        <h2 id="linea-titulo">Fases</h2>
        <p className="muted">
          {totalWeeks} {totalWeeks === 1 ? 'semana' : 'semanas'}{totalWeeks > 0 && who && ` · del ${shortDate(mondayOf(plan.start_date), true)} al ${shortDate(planEnd(plan, blocks), true)}`}
        </p>
        <div className="phasebar">
          <div role="list" aria-label="Línea de tiempo">
            {blocks.map((b) => (
              <button key={b.id} type="button" role="listitem" aria-pressed={b.id === block?.id} {...phaseProps(b)}
                style={{ ...phaseProps(b).style, flexGrow: b.weeks }} onClick={() => { setBlockId(b.id); setWeek(null) }}>
                {b.name}<small>{b.weeks} sem</small>
              </button>
            ))}
          </div>
          <button type="button" className="add" aria-label="Añadir una fase" disabled={busy} onClick={addBlock}>+</button>
        </div>

        {block && (
          <div role="group" aria-label={`Fase ${block.name}`}>
            <div className="title-row">
              <h3>{`${block.name} · ${block.weeks} ${block.weeks === 1 ? 'semana' : 'semanas'}`}</h3>
              <button type="button" className="link" aria-label="Editar fase" onClick={() => setPanel('fase')}>Editar</button>
            </div>
            <div className="scroll-chips" role="group" aria-label="Semana">
              <button type="button" aria-pressed={week === null} onClick={() => setWeek(null)}>Semana tipo</button>
              {Array.from({ length: block.weeks }, (_, i) => i + 1).map((n) => (
                <button key={n} type="button" aria-pressed={week === n} onClick={() => setWeek(n)}
                  aria-label={`Semana ${n}${block.custom_weeks.includes(n) ? ', retocada' : ''}`}>Semana {n}{block.custom_weeks.includes(n) && ' •'}</button>
              ))}
            </div>
            {sessions.length === 0 && <p className="warn">Toca + en un día para poner su primera sesión.</p>}
            {follows && (
              <p className="muted">La semana {week} sigue la semana tipo.{' '}
                <button type="button" className="link" disabled={busy} onClick={() => retouch(block, week!)}>Retocar esta semana</button></p>
            )}
            {custom && (
              <p className="muted">Semana {week} retocada.{' '}
                <button type="button" className="link" disabled={busy} onClick={() => unretouch(block, week!)}>Volver a la semana tipo</button></p>
            )}
            <ul className="daylist" aria-label="Días">
              {WEEKDAYS.map((day, wd) => {
                const on = shownSessions.filter((s) => s.weekday === wd)
                return (
                  <li key={day}>
                    <span aria-label={day}>{day === 'Miércoles' ? 'X' : day[0]}</span>
                    <div>
                      {on.map((s) => (
                        <button key={s.id} type="button" title={kindLabel(s.kind)} onClick={() => void onDay(() => openSession(s.id))}>
                          <span className="ex-thumb" {...kindProps(s.kind)} aria-hidden="true"><KindIcon kind={s.kind} /></span>
                          <span className="dos"><b>{s.title}</b><small>{sessionLine(detail.exercises.filter((e) => e.session_id === s.id))}</small></span>
                        </button>
                      ))}
                      {on.length === 0 && <small className="muted">Descanso</small>}
                    </div>
                    <button type="button" className="add" aria-label={`Añadir al ${day.toLowerCase()}`} disabled={busy}
                      onClick={() => void onDay(() => (sessions.length ? setAdding(wd) : void addSession(wd, null)))}>+</button>
                  </li>
                )
              })}
            </ul>
          </div>
        )}
      </section>

      {plan.group_id && <p className="muted">Es el mismo plan para todo el grupo: lo que cambies llega a todos. Para cambiar solo el de una persona, asígnale una copia.</p>}

      {panel === 'asignar' && data && (
        <AssignSheet data={data} me={me} today={today} source={{ plan: plan.id }} onClose={() => setPanel(null)} onAssigned={(to) => {
          if (draft) void run(async () => { await keep() }, `Asignado ${to}`)
          else setSaid(`Asignado ${to}`)
          return readData()
        }} />
      )}
      {panel === 'menu' && (
        <Sheet title={plan.name} onClose={() => setPanel(null)}>
          <form className="new-folder" onSubmit={(e) => { e.preventDefault(); change({}); setPanel(null) }}>
            <input aria-label="Nombre del plan" maxLength={60} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <button type="submit" disabled={busy}>Cambiar nombre</button>
          </form>
          <div className="choices">
            {coach && who ? (
              <button type="button" className="secondary" disabled={busy} onClick={() => { setPanel(null); void run(async () => { await copyPlan(plan.id, {}) }, 'Guardada en tus plantillas') }}>Guardar como plantilla</button>
            ) : (
              <button type="button" className="secondary" disabled={busy} onClick={() => run(async () => {
                setPanel(null)
                const copy = `/entreno/planes/${await copyPlan(plan.id, coach ? {} : { client: me })}`
                if (draft) exit(copy) // duplicar no la da por guardada
                else navigate(copy)
              })}>{coach ? 'Duplicar plantilla' : 'Duplicar plan'}</button>
            )}
            <button type="button" className="secondary danger" disabled={busy}
              onClick={async () => { if (await ask(`¿Borrar el plan «${plan.name}»?`, 'Borrar plan')) void run(async () => { await deletePlan(plan.id); up(list) }) }}>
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
              onClick={async () => { if (await ask(`¿Borrar la fase «${block.name}» y sus sesiones?`, 'Borrar fase')) { setPanel(null); run(() => deleteBlock(block.id)) } }}>Quitar esta fase</button>
          </div>
        </Sheet>
      )}

      {adding !== null && block && (
        <AddSession detail={detail} block={block} week={custom ? week : null} weekday={adding} busy={busy}
          onCopy={(s) => void addSession(adding, s)} onNew={() => void addSession(adding, null)} onClose={() => setAdding(null)} />
      )}
      {draftSheet}
      {bar}
    </main>
  )
}

function BlockForm({ block, busy, onSave }: { block: PlanBlock; busy: boolean; onSave: (v: Partial<PlanBlock>) => void }) {
  const [v, setV] = useState({ name: block.name, goal: block.goal, weeks: String(block.weeks) })
  const [color, setColor] = useState<number>() // solo el que se toque: sin él manda el objetivo
  // El nombre sigue al objetivo mientras no lo haya puesto el entrenador
  const auto = (name: string) => /^(Bloque|Fase) \d+$/.test(name) || Object.values<string>(BLOCK_GOALS).includes(name)
  return (
    <form className="sheet-form" onSubmit={(e) => {
      e.preventDefault()
      const weeks = Number(v.weeks)
      if (v.name.trim()) onSave({ name: v.name.trim(), goal: v.goal, weeks, custom_weeks: block.custom_weeks.filter((w) => w <= weeks), ...(color !== undefined && { color }) })
    }}>
      <label>Nombre<input required maxLength={40} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></label>
      <label>Objetivo
        <MenuSelect label="Objetivo" chosen={[v.goal]} options={Object.entries(BLOCK_GOALS).map(([value, label]) => ({ value, label }))}
          onChange={([g]) => setV({ ...v, goal: g!, name: auto(v.name) ? BLOCK_GOALS[g as keyof typeof BLOCK_GOALS] : v.name })} />
      </label>
      <ColorPicker value={color ?? colorOf({ goal: v.goal, color: block.color })} busy={busy} onPick={setColor} />
      <label>Semanas
        <input type="number" inputMode="numeric" required min={1} max={52} step={1} value={v.weeks} onChange={(e) => setV({ ...v, weeks: e.target.value })} />
      </label>
      <button type="submit" disabled={busy}>Guardar</button>
    </form>
  )
}
