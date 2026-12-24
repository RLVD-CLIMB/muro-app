import type { Plan } from './plans.ts'

/** Alguien que lleva o puede llevar un rocódromo */
export type Person = { id: string; name: string; plans: readonly Plan[]; isAdmin: boolean }
type Me = { me: string }

const list = new Intl.ListFormat('es')
/** Quien mira va primero y se le habla de tú */
const split = (people: readonly Person[], { me }: Me) => ({ mine: people.some((p) => p.id === me), others: people.filter((p) => p.id !== me).map((p) => p.name) })
const named = (people: readonly Person[], ctx: Me, you: string) => {
  const { mine, others } = split(people, ctx)
  return list.format(mine ? [you, ...others] : others)
}
/** El verbo que toca: una persona, varias, tú, o tú y otras */
const verb = (people: readonly Person[], ctx: Me, [one, many, you, all]: readonly [string, string, string, string]) => {
  const { mine, others } = split(people, ctx)
  return mine ? (others.length ? all : you) : others.length === 1 ? one : many
}

/** Un administrador no necesita la suscripción «sitio»; el resto, sí */
export const canRun = (p: Person) => p.isAdmin || p.plans.includes('sitio')
export const missingPlan = (people: readonly Person[]) => people.filter((p) => !canRun(p))

/** «Tú, Iker y Jon» */
export const runNames = (people: readonly Person[], ctx: Me) => named(people, ctx, 'Tú')

/** Qué pasa al guardar, en una o dos frases: el verbo va aparte porque se resalta */
export function whatChanges(added: readonly Person[], removed: readonly Person[], ctx: Me): { verb: string; who: string }[] {
  const start = removed.length ? ['Empieza', 'Empiezan', 'Empiezas', 'Empezáis'] as const : ['Se suma', 'Se suman', 'Te sumas', 'Os sumáis'] as const
  const keeps = removed.length > 0 && removed.every((p) => p.id !== ctx.me && p.plans.includes('sitio'))
  return [
    ...(added.length ? [{ verb: verb(added, ctx, start), who: `${named(added, ctx, 'tú')}.` }] : []),
    ...(removed.length ? [{ verb: verb(removed, ctx, ['Lo deja', 'Lo dejan', 'Lo dejas', 'Lo dejáis']), who: `${named(removed, ctx, 'tú')}${keeps ? `, que ${removed.length === 1 ? 'conserva' : 'conservan'} su suscripción` : ''}.` }] : []),
  ]
}

export const nowRun = (people: readonly Person[], ctx: Me) => `Ahora ${verb(people, ctx, ['lo lleva', 'lo llevan', 'lo llevas', 'lo lleváis'])} ${named(people, ctx, 'tú')}`

/** A quién le falta la suscripción para poder gestionarlo */
export function planNote(people: readonly Person[]): string {
  const one = people.length === 1
  return `${list.format(people.map((p) => p.name))} todavía no ${one ? 'puede' : 'pueden'} gestionarlo: ${one ? 'le' : 'les'} falta la suscripción de Administrador de sitio.`
}
