/** Aprender sesión a sesión: lo que hiciste la última vez y cómo te sentó decide lo de hoy. */
type Last = { exercise_id: string; date: string; value: number | null; rpe: number | null }

const kg = (n: number) => `${String(n).replace('.', ',')} kg`

export function suggestLoad(marks: Last[], exercise: { id: string; measure: string; category: string }, timed: boolean): { kg: number | null; text: string } | null {
  const last = marks.filter((m) => m.exercise_id === exercise.id && m.rpe != null).sort((a, b) => a.date.localeCompare(b.date)).at(-1)
  if (!last) return null
  const easy = last.rpe! < 7
  const hard = last.rpe! >= 9
  if (exercise.measure === 'kg' && last.value != null) {
    const step = exercise.category === 'dedos' ? 1 : 2.5 // los dedos suben más despacio
    const next = last.value + (easy ? step : hard ? -step : 0)
    return {
      kg: next,
      text: easy ? `La última vez con ${kg(last.value)} te sobraba: hoy prueba con ${kg(next)}.`
        : hard ? `La última vez con ${kg(last.value)} casi no pudiste: hoy baja a ${kg(next)}.`
          : `La última vez con ${kg(last.value)} fue lo justo: repite.`,
    }
  }
  if (!easy && !hard) return null
  const how = easy ? (timed ? 'aguanta un par de segundos más' : 'haz una o dos repeticiones más') : (timed ? 'aguanta un poco menos' : 'haz alguna repetición menos')
  return { kg: null, text: `La última vez ${easy ? 'te sobraba' : 'casi no pudiste'}: hoy ${how}.` }
}
