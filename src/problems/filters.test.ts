import type { ProblemListItem } from '../data/problems.ts'
import { applyFilter, filterFromParams, filterToParams } from './filters.ts'

const row = (over: Partial<ProblemListItem>): ProblemListItem => ({
  id: 'x', name: '', version_id: 'v', setter_id: 'u', setter_grade: 10, consensus_grade: null,
  avg_stars: null, repeats: 0, description: '', feet_rule: 'marked', no_sharing: false, parent_id: null, is_draft: false,
  created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z', roles: {}, setterName: '',
  ...over,
})

const ids = (rows: ProblemListItem[]) => rows.map((r) => r.id)
const none = new Set<string>()

describe('applyFilter', () => {
  const rows = [
    row({ id: 'a', setter_grade: 9 }),
    row({ id: 'b', setter_grade: 10 }),
    row({ id: 'c', setter_grade: 12 }),
    row({ id: 'd', setter_grade: 13 }),
  ]

  test('el rango de grado deja fuera 9 y 13', () => {
    const out = applyFilter(rows, { gradeMin: 10, gradeMax: 12, sort: 'newest' }, none)
    expect(ids(out).sort()).toEqual(['b', 'c'])
  })

  test('el autor se busca por texto, sin tildes ni mayúsculas, y solo desde tres letras', () => {
    const r = [row({ id: 'a', setterName: 'María' }), row({ id: 'b', setterName: 'Beto' })]
    expect(ids(applyFilter(r, { setterText: 'mari', sort: 'newest' }, none))).toEqual(['a'])
    expect(filterFromParams(new URLSearchParams('creador=ma')).setterText).toBeUndefined()
    expect(filterFromParams(filterToParams({ setterText: 'mar', sort: 'newest' })).setterText).toBe('mar')
  })

  test('sin ascensiones el grado es el del marcador', () => {
    const r = [row({ id: 'a', setter_grade: 11, consensus_grade: null }), row({ id: 'b', setter_grade: 11, consensus_grade: 13 })]
    expect(ids(applyFilter(r, { gradeMin: 10, gradeMax: 12, sort: 'newest' }, none))).toEqual(['a'])
  })

  test('con ascensiones manda el consenso', () => {
    const r = [row({ id: 'a', setter_grade: 9, consensus_grade: 11 })]
    expect(ids(applyFilter(r, { gradeMin: 10, gradeMax: 12, sort: 'newest' }, none))).toEqual(['a'])
  })

  test('notMine quita los bloques que ya están hechos', () => {
    const out = applyFilter(rows, { sort: 'newest', done: 'notMine' }, new Set(['a', 'c']))
    expect(ids(out).sort()).toEqual(['b', 'd'])
  })

  test('mine deja solo los hechos', () => {
    const out = applyFilter(rows, { sort: 'newest', done: 'mine' }, new Set(['a', 'c']))
    expect(ids(out).sort()).toEqual(['a', 'c'])
  })

  test('minStars usa la media de estrellas; sin estrellas cuenta como 0', () => {
    const r = [row({ id: 'a', avg_stars: 3.5 }), row({ id: 'b', avg_stars: 2 }), row({ id: 'c', avg_stars: null })]
    expect(ids(applyFilter(r, { minStars: 3, sort: 'newest' }, none))).toEqual(['a'])
  })

  test('setterId deja solo los bloques de ese autor', () => {
    const r = [row({ id: 'a', setter_id: 'u1' }), row({ id: 'b', setter_id: 'u2' })]
    expect(ids(applyFilter(r, { setterId: 'u2', sort: 'newest' }, none))).toEqual(['b'])
  })

  test('popular ordena por repeticiones descendentes', () => {
    const r = [row({ id: 'a', repeats: 2 }), row({ id: 'b', repeats: 7 }), row({ id: 'c', repeats: 4 })]
    expect(ids(applyFilter(r, { sort: 'popular' }, none))).toEqual(['b', 'c', 'a'])
  })

  test('grade ordena de menor a mayor grado', () => {
    const r = [row({ id: 'a', setter_grade: 12 }), row({ id: 'b', setter_grade: 4 }), row({ id: 'c', setter_grade: 8, consensus_grade: 6 })]
    expect(ids(applyFilter(r, { sort: 'grade' }, none))).toEqual(['b', 'c', 'a'])
  })

  test('newest ordena por fecha de creación, más reciente primero', () => {
    const r = [
      row({ id: 'old', created_at: '2026-01-01T00:00:00Z' }),
      row({ id: 'new', created_at: '2026-03-01T00:00:00Z' }),
    ]
    expect(ids(applyFilter(r, { sort: 'newest' }, none))).toEqual(['new', 'old'])
  })

  test('los borradores nunca salen, con o sin filtros', () => {
    const r = [row({ id: 'a' }), row({ id: 'd', is_draft: true, setter_id: 'u' })]
    expect(ids(applyFilter(r, { sort: 'newest' }, none))).toEqual(['a'])
    expect(ids(applyFilter(r, { sort: 'popular', setterId: 'u' }, none))).toEqual(['a'])
  })

  test('no modifica el array de entrada', () => {
    const r = [row({ id: 'a', repeats: 1 }), row({ id: 'b', repeats: 5 })]
    applyFilter(r, { sort: 'popular' }, none)
    expect(ids(r)).toEqual(['a', 'b'])
  })
})

describe('filterFromParams / filterToParams', () => {
  test('ida y vuelta por la URL', () => {
    const f = { gradeMin: 10, gradeMax: 14, minStars: 3, setterId: 'u1', done: 'notMine' as const, sort: 'grade' as const }
    const p = filterToParams(f)
    expect(p.get('gmin')).toBe('10')
    expect(p.get('gmax')).toBe('14')
    expect(p.get('stars')).toBe('3')
    expect(p.get('autor')).toBe('u1')
    expect(p.get('hechos')).toBe('notMine')
    expect(p.get('orden')).toBe('grade')
    expect(filterFromParams(p)).toEqual(f)
  })

  test('sin filtros, la URL vacía equivale a orden recientes', () => {
    expect(filterFromParams(new URLSearchParams())).toEqual({ sort: 'newest' })
    expect(filterToParams({ sort: 'newest' }).toString()).toBe('')
  })

  test('valores inválidos se ignoran', () => {
    expect(filterFromParams(new URLSearchParams('gmin=abc&orden=x'))).toEqual({ sort: 'newest' })
    expect(filterFromParams(new URLSearchParams('gmin=&stars=mucho&hechos=quizas'))).toEqual({ sort: 'newest' })
  })

  test('valores fuera de rango se ignoran', () => {
    for (const q of ['gmin=99', 'gmax=-1', 'gmin=2.5', 'stars=9', 'stars=0', 'stars=3.5']) {
      expect(filterFromParams(new URLSearchParams(q)), q).toEqual({ sort: 'newest' })
    }
    expect(filterFromParams(new URLSearchParams('gmin=0&stars=5'))).toEqual({ gradeMin: 0, minStars: 5, sort: 'newest' })
  })
})
