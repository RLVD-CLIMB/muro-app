import { canRun, missingPlan, nowRun, planNote, runNames, whatChanges, type Person } from './managers.ts'

const p = (id: string, name: string, plans: Person['plans'] = ['basica'], over: Partial<Person> = {}): Person => ({ id, name, plans, isAdmin: false, ...over })
const me = p('yo', 'Ana', [], { isAdmin: true })
const nerea = p('n', 'Nerea'), iker = p('i', 'Iker', ['basica', 'sitio']), jon = p('j', 'Jon')
const ctx = { me: 'yo' }

test('los nombres: el principal es «Tú» y va primero; la «y» cambia delante de i', () => {
  expect(runNames([iker, me], ctx)).toBe('Tú e Iker')
  expect(runNames([nerea, iker], ctx)).toBe('Nerea e Iker')
  expect(runNames([iker, jon, nerea], ctx)).toBe('Iker, Jon y Nerea')
  expect(runNames([me], ctx)).toBe('Tú')
})

test('lo que cambia: sumar, pasárselo a otra y solo quitar', () => {
  const say = (added: Person[], removed: Person[]) => whatChanges(added, removed, ctx).map((x) => `${x.verb} ${x.who}`).join(' ')
  expect(say([jon], [])).toBe('Se suma Jon.')
  expect(say([jon, nerea], [])).toBe('Se suman Jon y Nerea.')
  expect(say([jon], [iker])).toBe('Empieza Jon. Lo deja Iker, que conserva su suscripción.')
  expect(say([], [iker])).toBe('Lo deja Iker, que conserva su suscripción.')
  expect(say([iker], [me])).toBe('Empieza Iker. Lo dejas tú.')
  expect(say([me, jon], [])).toBe('Os sumáis tú y Jon.')
  // Sin la suscripción no hay nada que conservar
  expect(say([], [jon])).toBe('Lo deja Jon.')
  expect(say([], [])).toBe('')
})

test('el aviso al guardar concuerda con quién lo lleva', () => {
  expect(nowRun([iker, jon], ctx)).toBe('Ahora lo llevan Iker y Jon')
  expect(nowRun([jon], ctx)).toBe('Ahora lo lleva Jon')
  expect(nowRun([me], ctx)).toBe('Ahora lo llevas tú')
  expect(nowRun([jon, me], ctx)).toBe('Ahora lo lleváis tú y Jon')
})

test('a quién le falta la suscripción: a un administrador, no', () => {
  expect(canRun(me)).toBe(true)
  expect(missingPlan([me, nerea, iker, jon])).toEqual([nerea, jon])
  expect(planNote([nerea])).toBe('Nerea todavía no puede gestionarlo: le falta la suscripción de Administrador de sitio.')
  expect(planNote([nerea, jon])).toBe('Nerea y Jon todavía no pueden gestionarlo: les falta la suscripción de Administrador de sitio.')
})
