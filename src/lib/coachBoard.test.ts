import { expect, it } from 'vitest'
import { coachBoard, hurts, type BoardClient } from './coachBoard.ts'
import type { PlannedDay } from './training.ts'

const day = (date: string, done: boolean) => ({ date, done }) as PlannedDay
// 2026-12-17 es jueves
const ana: BoardClient = {
  id: 'a', name: 'Ana', days: [day('2026-12-14', true), day('2026-12-16', false), day('2026-12-17', false), day('2026-12-19', false)],
  logs: [{ id: 'l1', date: '2026-12-14', done: true, rpe: 4, comment: 'me molesta el anular' }],
  plan: { id: 'p', end: '2026-12-20' },
}

it('junta lo que pide atención y las cifras de la semana', () => {
  const b = coachBoard([ana], ['a'], '2026-12-17')
  expect(b.rows.get('a')).toMatchObject({ week: ['ok', '', 'skip', 'pend', '', 'pend', ''], done: 1, of: 4, attention: { text: 'Molestia', tone: 'bad' } })
  expect(b.hard).toHaveLength(1)
  expect(b.skipped[0]!.text).toBe('Miércoles sin hacer')
  expect(b.ending).toHaveLength(1)
  expect([b.trained, b.today, b.compliance, b.needing.size]).toEqual([1, 1, 33, 1])
})

it('no repite los avisos quitados', () => {
  const first = coachBoard([ana], [], '2026-12-17')
  const seen = new Set([...first.hard, ...first.skipped, ...first.ending].map((a) => a.ref))
  expect(coachBoard([ana], [], '2026-12-17', seen).needing.size).toBe(0)
})

it.each([['Me dolió un dedo', true], ['me dolía el codo', true], ['Molestias en el hombro', true], ['Sin molestias', false], ['ningún dolor', false],
  ['sin dolor en el codo, pero me molesta el anular', true], ['En los Dolomitas', false], ['', false],
  ['El codo derecho, desde la segunda serie', true], ['un tirón en el antebrazo', true], ['la muñeca', true], ['noto el dedo', true],
  ['El press de hombro, muy bien', false], ['El codo ya va bien, sin molestias', false], ['Ninguna', false], ['Buen día de dedos', false], ['Hoy tocaba tirón', false]])('reconoce una molestia: «%s»', (text, yes) => {
  expect(hurts(text)).toBe(yes)
})

it('un plan que acaba lleva el lunes en que empieza el siguiente', () => {
  expect(coachBoard([ana], [], '2026-12-17').ending[0]!.date).toBe('2026-12-21')
})

it('una sesión saltada lleva su día, para abrirla directamente', () => {
  expect(coachBoard([ana], [], '2026-12-17').skipped[0]!.date).toBe('2026-12-16')
})
