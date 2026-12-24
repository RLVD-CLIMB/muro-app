import { deleteSessionExercise, saveAthlete, saveSessionExercise, type Athlete, type PlanDetail } from '../data/training.ts'
import { swapFor, type Opinion } from '../lib/onboarding.ts'
import { libraryIds } from './createPlan.ts'

export type Said = { exerciseId: string; name: string; opinion: Opinion }

/** Cambia el plan según lo que se ha dicho y lo recuerda para los planes siguientes. */
export async function applyOpinions(detail: PlanDetail, athlete: Athlete, said: Said[]) {
  const answers = { ...athlete.answers, opinion: { ...athlete.answers.opinion, ...Object.fromEntries(said.map((s) => [s.name, s.opinion])) } }
  await saveAthlete({ ...athlete, answers })
  const library = await libraryIds()
  for (const s of said) {
    const other = s.opinion === 'gusta' ? swapFor(s.name, answers) : null
    const exercise_id = other && library.get(other.name)
    for (const row of detail.exercises.filter((e) => e.exercise_id === s.exerciseId)) {
      if (s.opinion === 'molesta') await deleteSessionExercise(row.id)
      else if (other && exercise_id) {
        const { name: _, section: __, ...how } = other
        await saveSessionExercise({ reps: null, work_s: null, rest_s: null, load_kg: null, load_pct: null, load_step: null, test_exercise_id: null, notes: '', ...how, exercise_id }, row.id)
      }
    }
  }
}
