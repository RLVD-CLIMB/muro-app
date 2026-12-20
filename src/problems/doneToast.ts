import { listClimbs } from '../data/community.ts'
import { listGradePoints } from '../data/gradePoints.ts'
import { league, pointsFor } from '../lib/league.ts'
import { localToday } from '../lib/today.ts'
import { toast } from '../ui/toast.ts'

/** «+10 pts · ya vas 3.º este mes», después de apuntar. Si no se puede calcular, solo «Apuntado». */
export async function doneToast(userId: string, problemId: string) {
  try {
    const month = localToday().slice(0, 7)
    const last = new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate()
    const [climbs, table] = await Promise.all([listClimbs({ from: `${month}-01`, to: `${month}-${last}` }), listGradePoints()])
    const mine = climbs.filter((c) => c.userId === userId && c.problemId === problemId)
    const place = league(climbs, table).findIndex((r) => r.userId === userId) + 1
    // Repetir en el mismo mes no suma
    const pts = mine.length === 1 ? pointsFor(mine[0]!.grade, table) : 0
    toast([pts ? `+${pts} pts` : 'Apuntado', place ? `ya vas ${place}.º este mes` : ''].filter(Boolean).join(' · '))
  } catch {
    toast('Apuntado')
  }
}
