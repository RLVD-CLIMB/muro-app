import type { GradePoints } from './league.ts'
import { challengeProgress, longestStreak, periodRange, type GroupClimb } from './community.ts'
import { FONT_GRADES } from './grades.ts'

/** Veinte formas de medir una insignia, en el orden en que se ofrecen */
export const BADGE_KINDS = [
  'bloques', 'dia', 'semana', 'mes', 'dias', 'racha', 'semanas', 'meses', 'finde', 'grado',
  'dificiles', 'grados', 'escalera', 'repetir', 'puntos', 'autores', 'sinCompartir', 'estrellas5', 'rey', 'creados',
] as const
export type BadgeKind = (typeof BADGE_KINDS)[number]

/** Una regla de insignia: qué medir y cuánto. Las de la base de datos llevan nombre. */
export type BadgeDef = { id: string; icon: string; kind: BadgeKind; target: number; grade?: number; name?: string }
export type Badge = { id: string; icon: string; label: string; earned: boolean ; value: number; target: number; how: string }

/** Lo que hace falta saber de alguien para decidir qué insignias tiene */
export type BadgeContext = {
  /** Los puntos por grado del administrador */
  points?: GradePoints
 
  /** Todas sus ascensiones */
  climbs: GroupClimb[]
  /** Bloques a los que ha dado 5 estrellas */
  stars5: number
  /** En cuántos bloques es rey ahora */
  kings: number
  /** Bloques que ha creado */
  sets: number
}

type KindInfo = { text: string; needsGrade?: boolean; name: (d: BadgeDef) => string }
const G = (d: BadgeDef) => FONT_GRADES[d.grade ?? 0]

/** Qué mide cada tipo (como en Strava, Duolingo o Apple Fitness: totales, mejores marcas, rachas, variedad y estilo) */
export const KINDS: Record<BadgeKind, KindInfo> = {
  bloques: { text: 'Bloques distintos en total', name: (d) => `${d.target} bloques` },
  dia: { text: 'Bloques distintos en un solo día', name: (d) => `${d.target} en un día` },
  semana: { text: 'Bloques distintos en una semana', name: (d) => `${d.target} en una semana` },
  mes: { text: 'Bloques distintos en un mes', name: (d) => `${d.target} en un mes` },
  dias: { text: 'Días escalados en total', name: (d) => `${d.target} días` },
  racha: { text: 'Días seguidos escalando', name: (d) => `${d.target} días seguidos` },
  semanas: { text: 'Semanas seguidas escalando', name: (d) => `${d.target} semanas` },
  meses: { text: 'Meses distintos escalando', name: (d) => `${d.target} meses` },
  finde: { text: 'Días de fin de semana escalados', name: (d) => `${d.target} findes` },
  grado: { text: 'Hacer un bloque de un grado o más', needsGrade: true, name: (d) => `Primer ${G(d)}` },
  dificiles: { text: 'Bloques de un grado o más, en total', needsGrade: true, name: (d) => `${d.target} de ${G(d)}+` },
  grados: { text: 'Grados distintos escalados', name: (d) => `${d.target} grados` },
  escalera: { text: 'Grados seguidos sin saltarse ninguno', name: (d) => `Escalera de ${d.target}` },
  repetir: { text: 'Repetir el mismo bloque', name: (d) => `Repetir ${d.target} veces` },
  puntos: { text: 'Puntos acumulados', name: (d) => `${d.target} puntos` },
  autores: { text: 'Bloques de autores distintos', name: (d) => `${d.target} autores` },
  sinCompartir: { text: 'Bloques «prohibido compartir»', name: (d) => `${d.target} sin compartir` },
  estrellas5: { text: 'Bloques valorados con 5 estrellas', name: (d) => `${d.target} de 5 estrellas` },
  rey: { text: 'Ser rey de varios bloques', name: (d) => `Rey de ${d.target}` },
  creados: { text: 'Bloques creados', name: (d) => `${d.target} creados` },
}

/** Las cuatro de siempre: salen mientras la base de datos no tenga ninguna */
export const DEFAULT_BADGES: BadgeDef[] = [
  { id: 'mes', icon: '🏅', kind: 'mes', target: 10 },
  { id: 'rey', icon: '👑', kind: 'rey', target: 2 },
  { id: 'semanas', icon: '🔥', kind: 'semanas', target: 4 },
  { id: '7b', icon: '⛰️', kind: 'grado', target: 1, grade: 12 },
]

export const badgeName = (d: BadgeDef): string => d.name || KINDS[d.kind].name(d)

const DAY = 86_400_000
const dayNumber = (iso: string) => Math.floor(Date.parse(`${iso}T00:00:00Z`) / DAY)
const distinct = <T,>(items: T[]) => [...new Set(items)]

/** La racha más larga de números seguidos */
function longestRun(values: number[]): number {
  const sorted = distinct(values).sort((a, b) => a - b)
  let best = 0
  let run = 0
  sorted.forEach((v, i) => {
    run = i && sorted[i - 1]! + 1 === v ? run + 1 : 1
    best = Math.max(best, run)
  })
  return best
}

/** Más bloques distintos en un mismo grupo (día, semana o mes) */
function bestGroup(climbs: GroupClimb[], key: (c: GroupClimb) => string): number {
  const groups = new Map<string, Set<string>>()
  for (const c of climbs) groups.set(key(c), (groups.get(key(c)) ?? new Set()).add(c.problemId))
  return Math.max(0, ...[...groups.values()].map((s) => s.size))
}

/** Cuánto lleva alguien de una insignia (se tiene cuando llega al objetivo) */
export function badgeValue(d: BadgeDef, { climbs, stars5, kings, sets, points }: BadgeContext): number {
  const blocks = new Map(climbs.map((c) => [c.problemId, c]))
  const grade = d.grade ?? 0
  switch (d.kind) {
    case 'bloques': return blocks.size
    case 'dia': return bestGroup(climbs, (c) => c.climbedOn)
    case 'semana': return bestGroup(climbs, (c) => periodRange('week', c.climbedOn).from)
    case 'mes': return bestGroup(climbs, (c) => c.climbedOn.slice(0, 7))
    case 'dias': return distinct(climbs.map((c) => c.climbedOn)).length
    case 'racha': return longestRun(climbs.map((c) => dayNumber(c.climbedOn)))
    case 'semanas': return longestStreak(climbs.map((c) => c.climbedOn))
    case 'meses': return distinct(climbs.map((c) => c.climbedOn.slice(0, 7))).length
    // 0 es domingo y 6 sábado
    case 'finde': return distinct(climbs.filter((c) => [0, 6].includes(new Date(`${c.climbedOn}T12:00:00Z`).getUTCDay())).map((c) => c.climbedOn)).length
    case 'grado': return climbs.some((c) => c.grade >= grade) ? d.target : 0
    case 'dificiles': return [...blocks.values()].filter((c) => c.grade >= grade).length
    case 'grados': return distinct(climbs.map((c) => c.grade)).length
    case 'escalera': return longestRun(climbs.map((c) => c.grade))
    case 'repetir': {
      const times = new Map<string, number>()
      for (const x of climbs) times.set(x.problemId, (times.get(x.problemId) ?? 0) + 1)
      return Math.max(0, ...times.values())
    }
    case 'puntos': return challengeProgress({ metric: 'puntos', target: 1 }, climbs, [], { from: '0000-01-01', to: '9999-12-31' }, points)
    case 'autores': return distinct(climbs.map((c) => c.setterId)).length
    case 'sinCompartir': return [...blocks.values()].filter((c) => c.noSharing).length
    case 'estrellas5': return stars5
    case 'rey': return kings
    case 'creados': return sets
  }
}

/** Todas las insignias, con las que ya se tienen marcadas */
export function badges(defs: BadgeDef[], context: BadgeContext): Badge[] {
  return defs.map((d) => {
    const value = badgeValue(d, context)
    return { id: d.id, icon: d.icon, label: badgeName(d), earned: value >= d.target, value: Math.min(value, d.target), target: d.target, how: KINDS[d.kind].text }
  })
}
