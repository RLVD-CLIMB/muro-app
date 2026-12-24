import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { addFolder, answerRequest, deleteQuestionnaire, deleteRequest, listFolders, listQuestionnaires, removeFolder, listRequests, saveQuestionnaire, sendRequest, type QRequest, type Questionnaire } from '../data/questionnaires.ts'
import { answerText, hasOptions, isAnswered, ourTemplate, problemWith, QUESTION_TYPES, tidy, type Block, type CoachAnswers, type CoachQuestion, type QType } from '../lib/questionnaire.ts'
import type { Question } from '../lib/onboarding.ts'
import { shortDate } from '../lib/training.ts'
import { MenuSelect } from '../ui/MenuSelect.tsx'
import { Sheet } from '../ui/Sheet.tsx'
import { useBackable } from '../ui/useBackable.ts'
import { QuestionField } from './QuestionField.tsx'
import { ask } from '../ui/ask.ts'

const message = (e: unknown) => (e instanceof Error ? e.message : 'Algo ha fallado')
const day = (at: string) => shortDate(new Date(at).toLocaleDateString('sv-SE'))
const newQuestion = (): CoachQuestion => ({ id: crypto.randomUUID(), text: '', type: 'texto' })
const count = (blocks: Block[]) => { const n = blocks.reduce((t, b) => t + b.questions.length, 0); return n === 1 ? '1 pregunta' : `${n} preguntas` }

type Draft = { id?: string; name: string; folder?: string; blocks: Block[] }
const BASE_FOLDERS = ['Iniciación', 'Tecnificación']
const folderNames = (list: Questionnaire[], extra: string[] = []) => [...new Set([...BASE_FOLDERS, ...list.map((q) => q.folder).filter(Boolean), ...extra])]
const blank = (folder: string): Draft => ({ name: '', folder, blocks: [{ title: '', questions: [newQuestion()] }] })
const template = (folder: string): Draft => ({ name: '', folder, blocks: ourTemplate() })

function NewChoices({ folder, onStart }: { folder: string; onStart: (d: Draft) => void }) {
  return (
    <div className="choices">
      <button type="button" onClick={() => onStart(template(folder))}>Usar el nuestro de plantilla</button>
      <button type="button" className="secondary" onClick={() => onStart(blank(folder))}>En blanco</button>
    </div>
  )
}

/** Los cuestionarios del entrenador, por bloques: verlos, crear y editar. */
export function CoachQuestionnaires({ adding, onAdded }: { /** El «+» está en la cabecera de quien la pone */ adding?: boolean; onAdded?: () => void } = {}) {
  const [list, setList] = useState<Questionnaire[]>()
  const [draft, setDraft] = useState<Draft | null>(null)
  const [open, setOpen] = useBackable('cuestionario')
  const [saved, setSaved] = useState<string[]>([])
  const [said, setSaid] = useState(false)
  const [newIn, setNewIn] = useState<string | null>(null)
  const [folder, setFolder] = useState('')
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(() => Promise.all([listQuestionnaires(), listFolders()])
    .then(([l, f]) => { setList(l); setSaved(f) }).catch((e) => setError(message(e))), [])
  useEffect(() => { void load() }, [load])
  const folders = folderNames(list ?? [], saved)
  const change = (action: Promise<unknown>) => { setError(null); action.then(load).catch((e) => setError(message(e))) }
  const create = () => {
    const name = folder.trim()
    if (!name) return
    setFolder('')
    if (!folders.includes(name)) change(addFolder(name))
  }

  const edit = (d: Draft) => { setSaid(false); setDraft(d); setOpen('si') }
  const close = () => { setOpen(null); void load() }
  const closeChoices = () => { setNewIn(null); if (adding) onAdded?.() }

  if (open && draft) return <Editor start={draft} folders={folders} onClose={close} onSaved={() => { setSaid(true); close() }} />
  const loose = list?.some((q) => !q.folder)
  return (
    <>
      <p className="muted page-sub">Ordénalos por tipo de persona. Se eligen al invitar a un cliente o desde su ficha.</p>
      {said && <p className="saved" role="status">✓ Guardado</p>}
      {error && <p role="alert" className="error">{error}</p>}
      {!list && !error && <p className="muted" aria-busy="true">Cargando…</p>}
      {list && [...folders, ...(loose ? [''] : [])].map((name) => {
        const forms = list.filter((q) => (q.folder || '') === name)
        return (
          <section key={name} aria-label={name || 'Sin bloque'}>
            <div className="title-row q-block">
              <h2 className="planes-h">{name || 'Sin bloque'} <small className="muted">{forms.length}</small></h2>
              <button type="button" className="plus" aria-label={`Cuestionario nuevo en ${name || 'Sin bloque'}`} onClick={() => setNewIn(name)}>+</button>
            </div>
            {forms.length === 0 && <p className="muted">Ninguno todavía</p>}
            {forms.length > 0 && <ul className="rows">
              {forms.map((q) => (
                <li key={q.id}><button type="button" className="row" onClick={() => edit(structuredClone(q))}>
                  <span className="ico" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6" /></svg></span>
                  <span className="row-txt"><b>{q.name}</b><small>{count(q.blocks)}</small></span>
                  <span className="chevron" aria-hidden="true">›</span>
                </button></li>
              ))}
            </ul>}
            {saved.includes(name) && !BASE_FOLDERS.includes(name) && forms.length === 0 && (
              <button type="button" className="link danger" onClick={() => change(removeFolder(name))}>Quitar bloque</button>
            )}
          </section>
        )
      })}
      {list && (
        <form className="new-folder" onSubmit={(e) => { e.preventDefault(); create() }}>
          <input aria-label="Bloque nuevo" placeholder="Bloque nuevo" maxLength={40} value={folder} onChange={(e) => setFolder(e.target.value)} />
          <button type="submit">Crear bloque</button>
        </form>
      )}
      {(adding || newIn !== null) && (
        <Sheet title="Nuevo cuestionario" onClose={closeChoices}>
          <NewChoices folder={newIn ?? ''} onStart={(d) => { closeChoices(); edit(d) }} />
        </Sheet>
      )}
    </>
  )
}

/** Al invitar: qué cuestionario le llega. Elegir uno, crearle uno a medida o ninguno. */
export function InviteForm({ name, busy, error, onInvite, onClose, changing }: {
  name: string; busy: boolean; error: string | null
  /** Ya es cliente y se le cambia: el nombre del que tiene, o '' si ninguno */
  changing?: string
  onInvite: (form: Pick<Draft, 'name' | 'blocks'> | null) => void; onClose: () => void
}) {
  const [list, setList] = useState<Questionnaire[]>()
  const [draft, setDraft] = useState<Draft | null>(null)
  const [creating, setCreating] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)
  const [saved, setSaved] = useState<string[]>([])
  useEffect(() => { listQuestionnaires().then(setList).catch((e) => setFailed(message(e))) }, [])
  useEffect(() => { listFolders().then(setSaved).catch((e) => setFailed(message(e))) }, [])
  const folders = folderNames(list ?? [], saved)
  return (
    <Sheet title={changing === undefined ? `Invitar a ${name}` : `Cambiar el cuestionario de ${name}`} onClose={onClose}>
      {(error ?? failed) && <p role="alert" className="error">{error ?? failed}</p>}
      {draft ? <Editor start={draft} folders={folders} saveLabel={changing === undefined ? 'Guardar e invitar' : 'Guardar y enviar'} onClose={() => setDraft(null)} onSaved={onInvite} />
        : creating ? (
          <>
            <NewChoices folder="" onStart={setDraft} />
            <button type="button" className="link" onClick={() => setCreating(false)}>Atrás</button>
          </>
        ) : (
          <>
            <p className="muted">{changing === undefined ? 'Elige el cuestionario que le llegará cuando acepte.' : changing ? `Ahora tiene: ${changing}` : 'Ahora no tiene ninguno'}</p>
            {!list && !failed && <p className="muted" aria-busy="true">Cargando…</p>}
            {[...folders, ''].map((folder) => {
              const forms = (list ?? []).filter((q) => (q.folder || '') === folder)
              return forms.length > 0 && (
                <div key={folder} className="choices">
                  <h3>{folder || 'Sin bloque'}</h3>
                  {forms.map((q) => <button key={q.id} type="button" className="secondary" disabled={busy} onClick={() => onInvite(q)}>{`${q.name} · ${count(q.blocks)}`}</button>)}
                </div>
              )
            })}
            <div className="choices">
              <button type="button" onClick={() => setCreating(true)}>Crear uno nuevo</button>
              {changing !== '' && <button type="button" className="link" disabled={busy} onClick={() => onInvite(null)}>{changing ? 'Quitar el cuestionario' : 'Invitar sin cuestionario'}</button>}
            </div>
          </>
        )}
    </Sheet>
  )
}

function Editor({ start, folders, saveLabel, onClose, onSaved }: {
  start: Draft; folders: string[]; saveLabel?: string; onClose: () => void
  /** Si se pasa, tras guardar se llama a esto en vez de cerrar. */
  onSaved?: (form: { name: string; blocks: Block[] }) => void
  /** Con `saveLabel` va dentro de una hoja: sin título y «Atrás» */
}) {
  const [name, setName] = useState(start.name)
  const [folder, setFolder] = useState(start.folder ?? '')
  const [blocks, setBlocks] = useState(start.blocks)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const setBlock = (i: number, b: Partial<Block>) => setBlocks((all) => all.map((x, n) => (n === i ? { ...x, ...b } : x)))
  const setQuestion = (i: number, id: string, patch: Partial<CoachQuestion>) =>
    setBlock(i, { questions: blocks[i]!.questions.map((q) => (q.id === id ? { ...q, ...patch } : q)) })
  const run = (action: () => Promise<unknown>, done = onClose) => {
    setBusy(true)
    setError(null)
    action().then(done).catch((e) => { setError(message(e)); setBusy(false) })
  }
  const save = () => {
    const missing = problemWith(name, blocks)
    if (missing) return setError(missing)
    const form = { name: name.trim(), folder, blocks: tidy(blocks) }
    run(() => saveQuestionnaire(form, start.id), onSaved ? () => onSaved(form) : onClose)
  }
  return (
    <form className="q-editor" onSubmit={(e) => { e.preventDefault(); save() }}>
      <div className="nav-top"><button type="button" className="back-nav" onClick={onClose}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>{saveLabel ? 'Atrás' : 'Cuestionarios'}</button></div>
      {!saveLabel && <h1>{start.id ? 'Editar cuestionario' : 'Cuestionario nuevo'}</h1>}
      <label>Nombre del cuestionario<input maxLength={60} placeholder="Ej. Iniciación" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label>Guardar en el bloque
        <MenuSelect label="Guardar en el bloque" chosen={[folder]} onChange={([v]) => setFolder(v!)}
          options={[...folders.map((f) => ({ value: f, label: f })), { value: '', label: 'Sin bloque' }]} />
      </label>
      {blocks.map((b, i) => (
        <fieldset key={b.questions[0]?.id ?? i} className="card">
          <legend className="sr-only">{`Bloque ${i + 1}`}</legend>
          <label>{`Nombre del bloque ${i + 1}`}<input maxLength={40} placeholder="Ej. Tu cuerpo" value={b.title} onChange={(e) => setBlock(i, { title: e.target.value })} /></label>
          {b.questions.map((q) => (
            <div key={q.id} className="q-item">
              <label>Pregunta<textarea rows={2} maxLength={200} value={q.text} onChange={(e) => setQuestion(i, q.id, { text: e.target.value })} /></label>
              <label>Tipo de respuesta
                <MenuSelect label="Tipo de respuesta" chosen={[q.type]} options={Object.entries(QUESTION_TYPES).map(([value, label]) => ({ value, label }))}
                  onChange={([t]) => setQuestion(i, q.id, { type: t as QType })} />
              </label>
              {hasOptions(q.type) && (
                <label>Opciones, una por línea
                  <textarea rows={Math.max(3, (q.options?.length ?? 0) + 1)} value={(q.options ?? []).join('\n')} onChange={(e) => setQuestion(i, q.id, { options: e.target.value.split('\n') })} />
                </label>
              )}
              <button type="button" className="link danger" onClick={() => setBlock(i, { questions: b.questions.filter((x) => x.id !== q.id) })}>Quitar pregunta</button>
            </div>
          ))}
          <button type="button" className="secondary" onClick={() => setBlock(i, { questions: [...b.questions, newQuestion()] })}>+ Añadir pregunta</button>
          <button type="button" className="link danger" onClick={async () => { if (await ask(`¿Quitar el bloque ${i + 1} y sus preguntas?`, 'Quitar bloque')) setBlocks(blocks.filter((_, n) => n !== i)) }}>Quitar bloque</button>
        </fieldset>
      ))}
      <button type="button" className="secondary" onClick={() => setBlocks([...blocks, { title: '', questions: [newQuestion()] }])}>+ Añadir bloque</button>
      {error && <p role="alert" className="error">{error}</p>}
      <button type="submit" disabled={busy}>{saveLabel ?? 'Guardar'}</button>
      {start.id && <button type="button" className="link danger" disabled={busy}
        onClick={async () => { if (await ask(`¿Borrar «${name}»? Lo ya pedido a tus clientes se conserva.`, 'Borrar cuestionario')) void run(() => deleteQuestionnaire(start.id!)) }}>Borrar cuestionario</button>}
    </form>
  )
}

/** En la ficha del cliente: lo pedido, sus respuestas y pedir otro. */
export function ClientQuestionnaires({ clientId, name }: { clientId: string; name: string }) {
  const [list, setList] = useState<QRequest[]>()
  const [mine, setMine] = useState<Questionnaire[]>([])
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(() => listRequests(clientId).then(setList).catch((e) => setError(message(e))), [clientId])
  useEffect(() => { void load() }, [load])
  useEffect(() => { listQuestionnaires().then(setMine).catch((e) => setError(message(e))) }, [])
  const run = (action: () => Promise<unknown>) => {
    setBusy(true)
    setError(null)
    action().then(load).then(() => setAsking(false)).catch((e) => setError(message(e))).finally(() => setBusy(false))
  }
  return (
    <>
      {error && <p role="alert" className="error">{error}</p>}
      {!list && !error && <p className="muted" aria-busy="true">Cargando…</p>}
      {list?.length === 0 && <p className="muted">{`Aún no le has pedido ninguno a ${name}.`}</p>}
      {list?.map((r) => (
        <details key={r.id} className="card q-request" role="group" aria-label={r.name}>
          <summary><strong>{r.name}</strong><small className="muted">{r.answered_at ? `Contestado el ${day(r.answered_at)}` : `Pedido el ${day(r.sent_at)} · sin contestar`}</small></summary>
          {r.answers && r.blocks.map((b) => (
            <section key={b.title}>
              <h3>{b.title}</h3>
              <dl>{b.questions.map((q) => <div key={q.id}><dt>{q.text}</dt><dd>{answerText(q, r.answers!)}</dd></div>)}</dl>
            </section>
          ))}
          <button type="button" className="link danger" disabled={busy} onClick={async () => { if (await ask(`¿Borrar «${r.name}» y sus respuestas?`, 'Borrar respuestas')) void run(() => deleteRequest(r.id)) }}>Borrar</button>
        </details>
      ))}
      <button type="button" className="today-go" onClick={() => setAsking(true)}>Pedir un cuestionario</button>
      {asking && (
        <Sheet title="Pedir un cuestionario" onClose={() => setAsking(false)}>
          {mine.length === 0 && <p>Aún no tienes ninguno. <Link to="/entreno?tab=planes&ver=cuestionarios">Crear uno</Link></p>}
          <div className="choices">
            {mine.map((q) => <button key={q.id} type="button" className="secondary" disabled={busy} onClick={() => run(() => sendRequest(clientId, q))}>{`${q.name} · ${count(q.blocks)}`}</button>)}
          </div>
        </Sheet>
      )}
    </>
  )
}

/** En Entreno del cliente: lo que le han pedido y aún no ha contestado. */
export function PendingQuestionnaires({ me, names }: { me: string; names: Map<string, string> }) {
  const [list, setList] = useState<QRequest[]>([])
  const [open, setOpen] = useState<QRequest | null>(null)
  const load = useCallback(() => listRequests(me).then((all) => setList(all.filter((r) => !r.answered_at))).catch(() => {}), [me])
  useEffect(() => { void load() }, [load])
  const coach = (r: QRequest) => names.get(r.coach_id) ?? 'Tu entrenador'
  return (
    <>
      {list.map((r) => (
        <section key={r.id} className="card q-pending" aria-label={`Cuestionario ${r.name}`}>
          <p><strong>{coach(r)}</strong> te pide que contestes «{r.name}».</p>
          <button type="button" onClick={() => setOpen(r)}>Contestar</button>
        </section>
      ))}
      {open && <Fill request={open} coach={coach(open)} onClose={() => setOpen(null)} onSent={() => { setOpen(null); void load() }} />}
    </>
  )
}

function Fill({ request, coach, onClose, onSent }: { request: QRequest; coach: string; onClose: () => void; onSent: () => void }) {
  // Se guarda en este móvil para poder salir y seguir después
  const key = `cuestionario:${request.id}`
  const [answers, setAnswers] = useState<CoachAnswers>(() => { try { return JSON.parse(localStorage.getItem(key) ?? '{}') as CoachAnswers } catch { return {} } })
  const [step, setStep] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const all = request.blocks.flatMap((b) => b.questions.map((q) => ({ q, block: b.title })))
  const { q, block } = all[step]!
  const last = step === all.length - 1
  const set = (v: number | number[] | string | undefined) => {
    const next = { ...answers }
    if (v === undefined || v === '') delete next[q.id]
    else next[q.id] = v
    setAnswers(next)
    try { localStorage.setItem(key, JSON.stringify(next)) } catch { /* sin sitio: se sigue sin borrador */ }
  }
  const field = {
    key: q.id, group: 0, text: q.text, why: q.why ?? '', options: q.options ?? [], multi: q.type === 'varias', date: q.type === 'fecha',
    num: q.type === 'numero' ? { min: 0, max: 10000, unit: '' } : undefined,
  } as unknown as Question
  const next = () => {
    if (!last) return setStep(step + 1)
    setBusy(true)
    setError(null)
    answerRequest(request.id, answers).then(() => { localStorage.removeItem(key); onSent() }).catch((e) => { setError(message(e)); setBusy(false) })
  }
  return (
    <Sheet title={request.name} onClose={onClose}>
      <div className="onboarding one">
        {step === 0 && <p className="warn">{`${coach} verá lo que contestes. Puede haber preguntas de salud: contesta solo si quieres compartirlo.`}</p>}
        <progress max={all.length} value={step + 1} aria-label="Pantalla" />
        <p className="muted">{`${step + 1} de ${all.length} · ${block}`}</p>
        {q.type === 'texto' ? (
          <div className="question">
            <h3>{q.text}</h3>
            <textarea rows={4} maxLength={1000} aria-label={q.text} value={(answers[q.id] as string | undefined) ?? ''} onChange={(e) => set(e.target.value)} />
          </div>
        ) : <QuestionField key={q.id} q={field} a={answers as never} onChange={set} />}
        {error && <p role="alert" className="error">{error}</p>}
        <button type="button" className="today-go" disabled={busy || !isAnswered(q, answers)} onClick={next}>{last ? 'Enviar respuestas' : 'Siguiente'}</button>
        {step > 0 && <button type="button" className="link" onClick={() => setStep(step - 1)}>Atrás</button>}
      </div>
    </Sheet>
  )
}
