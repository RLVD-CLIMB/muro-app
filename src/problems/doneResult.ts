import { listAscents } from '../data/ascents.ts'
import { listClimbs } from '../data/community.ts'
import { listGradePoints } from '../data/gradePoints.ts'
import { king } from '../lib/community.ts'
import { league, pointsFor } from '../lib/league.ts'
import { localToday } from '../lib/today.ts'

export type DoneResult = { points: number; lines: [icon: string, text: string][] }

/** Lo que se ha ganado al apuntar: puntos, puesto del mes y corona del bloque. */
export async function doneResult(userId: string, problemId: string): Promise<DoneResult> {
  const today = localToday(), month = today.slice(0, 7)
  const last = new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate()
  const [climbs, table, ascents] = await Promise.all([
    listClimbs({ from: `${month}-01`, to: `${month}-${last}` }), listGradePoints(), listAscents(problemId)])
  const mine = climbs.filter((c) => c.userId === userId && c.problemId === problemId)
  const place = (list: typeof climbs) => league(list, table).findIndex((r) => r.userId === userId) + 1
  // Repetir en el mismo mes no suma; quien no sale en Comunidad tampoco
  const points = mine.length === 1 && !mine[0]!.hidden ? pointsFor(mine[0]!.grade, table) : 0
  const now = place(climbs), before = points ? place(climbs.filter((c) => c !== mine[0])) : now
  const lines: DoneResult['lines'] = []
  if (now) lines.push(['🏆', now < before || !before ? `Subes al ${now}.º del mes` : `Vas ${now}.º este mes`])
  const crown = king(ascents, today), me = king(ascents.filter((a) => a.userId === userId), today)
  if (crown && me) {
    const left = crown.times - me.times + 1
    lines.push(['👑', crown.userId === userId ? 'El rey de este bloque eres tú'
      : `Te ${left === 1 ? 'falta 1 vez' : `faltan ${left} veces`} para quitarle la corona a ${crown.name}`])
  }
  return { points, lines }
}
