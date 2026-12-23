import { useCallback, useEffect, useState } from 'react'
import { deleteClimbLog, listClimbLogs, saveClimbLog } from '../data/training.ts'
import { CLIMB_KINDS, climbGrade, climbSummary, weekSummary, type ClimbKind, type ClimbLog } from '../lib/climbing.ts'
import { FONT_GRADES } from '../lib/grades.ts'
import { addDays, shortDate } from '../lib/training.ts'
import { MenuSelect } from '../ui/MenuSelect.tsx'
import { Sheet } from '../ui/Sheet.tsx'
import { ask } from '../ui/ask.ts'

/** Apuntar un día de escalada: no es parte obligatoria del plan, pero cuenta para calcularlo. */
export function ClimbSheet({ today, onClose, onSaved }: { today: string; onClose: () => void; onSaved: () => void }) {
  const [kind, setKind] = useState<ClimbKind>('bloque')
  const [date, setDate] = useState(today)
  const [other, setOther] = useState(false)
  const [tries, setTries] = useState(1)
  const [grade, setGrade] = useState(4)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const unit = kind === 'largos' ? 'largos' : 'pegues'
  const days: [string, string][] = [['Hoy', today], ['Ayer', addDays(today, -1)]]

  function save() {
    setBusy(true)
    setError(null)
    // En largos el número es de largos; en bloque y deportiva, de pegues al grado más duro
    const items = kind === 'largos' ? Array.from({ length: tries }, () => ({ g: grade, a: 1, s: true })) : [{ g: grade, a: tries, s: true }]
    saveClimbLog({ date, kind, place: '', items })
      .then(onSaved)
      .catch(() => { setError('No se pudo guardar'); setBusy(false) })
  }
  return (
    <Sheet title="Apuntar escalada" onClose={onClose}>
      <div className="seg" role="group" aria-label="Qué has hecho">
        {Object.entries(CLIMB_KINDS).map(([k, label]) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k as ClimbKind)}>{label}</button>)}
      </div>
      <p className="fieldlbl">¿Cuándo?</p>
      <div className="chips44" role="group" aria-label="Día">
        {days.map(([label, d]) => <button key={label} type="button" aria-pressed={!other && date === d} onClick={() => { setOther(false); setDate(d) }}>{label}</button>)}
        <button type="button" aria-pressed={other} onClick={() => setOther(true)}>Otro día…</button>
      </div>
      {other && <label>Día<input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value || today)} /></label>}
      <p className="fieldlbl">{unit === 'largos' ? 'Largos' : 'Pegues'}</p>
      <div className="stepper">
        <button type="button" aria-label="Uno menos" disabled={tries <= 1} onClick={() => setTries(tries - 1)}>−</button>
        <output>{tries}<small>{unit}</small></output>
        <button type="button" aria-label="Uno más" disabled={tries >= 99} onClick={() => setTries(tries + 1)}>+</button>
      </div>
      <label>Grado más duro
        <MenuSelect label="Grado más duro" chosen={[String(grade)]} options={FONT_GRADES.map((_, g) => ({ value: String(g), label: climbGrade(kind, g) }))}
          onChange={([g]) => g && setGrade(Number(g))} />
      </label>
      {error && <p role="alert" className="error">{error}</p>}
      <div className="sheet-actions">
        <button type="button" disabled={busy} onClick={save}>Guardar</button>
        <button type="button" className="link" onClick={onClose}>Cancelar</button>
      </div>
    </Sheet>
  )
}

/** Los días de escalada apuntados. Con `readOnly` los mira el entrenador. */
export function ClimbList({ clientId, today, readOnly }: { clientId: string; today: string; readOnly?: boolean }) {
  const [list, setList] = useState<ClimbLog[]>([])
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(() => { listClimbLogs(clientId).then(setList).catch(() => setError('No se pudo cargar la escalada')) }, [clientId])
  useEffect(() => { load() }, [load])
  const rows = (
    <ul className="rows">
      {list.slice(0, 20).map((l) => (
        <li key={l.id} className="climb-day">
          <span><b>{`${CLIMB_KINDS[l.kind]}${l.place ? ` · ${l.place}` : ''}`}</b><small>{`${shortDate(l.date)} · ${climbSummary(l)}`}</small></span>
          {!readOnly && <button type="button" className="link" aria-label={`Borrar escalada del ${shortDate(l.date)}`}
            onClick={async () => { if (await ask('¿Borrar este día de escalada?', 'Borrar día')) deleteClimbLog(l.id).then(load).catch(() => setError('No se pudo borrar')) }}>×</button>}
        </li>
      ))}
    </ul>
  )
  const week = weekSummary(list, today)
  return (
    <section className="climbs" aria-label="Escalada">
      <div className="sec-head">
        <h2>Escalada</h2>
        {!readOnly && <button type="button" className="link" onClick={() => setAdding(true)}>+ Apuntar</button>}
      </div>
      {error && <p role="alert" className="error">{error}</p>}
      {list.length === 0 ? <p className="muted">Aún no hay días de escalada apuntados.</p> : (
        <details className="climb-week">
          <summary><strong>{`Esta semana: ${week.days} ${week.days === 1 ? 'día' : 'días'}`}</strong><span className="muted">{week.text}</span></summary>
          {rows}
        </details>
      )}
      {adding && <ClimbSheet today={today} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); load() }} />}
    </section>
  )
}
