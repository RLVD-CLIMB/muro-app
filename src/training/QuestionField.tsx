import { answered, type Answers, type Question } from '../lib/onboarding.ts'
import { todayLocal } from '../lib/training.ts'

/** Una pregunta del cuestionario con su campo: opciones, número o fecha. */
export function QuestionField({ q, a, onChange, className = 'answers' }: {
  q: Question; a: Partial<Answers>; onChange: (v: number | number[] | string | undefined) => void; className?: string
}) {
  const value = a[q.key]
  return (
    <div className="question" role="group" aria-label={q.text}>
      <h3>{q.text}</h3>
      <p className="muted">{q.why}</p>
      {q.num ? (
        <label className="num-field">
          <input type="number" inputMode="decimal" min={q.num.min} max={q.num.max} aria-label={q.text}
            value={typeof value === 'number' ? value : ''} onChange={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value))} />
          <span>{q.num.unit}</span>
          {typeof value === 'number' && !answered(q, a) && <small role="alert" className="error">{`Entre ${q.num.min} y ${q.num.max} ${q.num.unit}`}</small>}
        </label>
      ) : q.date ? (
        <input type="date" aria-label={q.text} min={todayLocal()} value={typeof value === 'string' ? value : ''} onChange={(e) => onChange(e.target.value || undefined)} />
      ) : (
        <div className={className}>
          {q.options.map((o, i) => {
            const on = Array.isArray(value) ? value.includes(i) : value === i
            return (
              <button key={o} type="button" aria-pressed={on} onClick={() => {
                if (q.multi) {
                  const now = (value as number[] | undefined) ?? []
                  onChange(now.includes(i) ? now.filter((x) => x !== i) : [...now, i])
                } else onChange(i)
              }}>{o}</button>
            )
          })}
        </div>
      )}
    </div>
  )
}
