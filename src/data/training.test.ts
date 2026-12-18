import { readFileSync } from 'node:fs'
import { beforeEach, expect, test, vi } from 'vitest'

// Cada lectura apunta la tabla y las columnas por las que ordena
const reads = vi.hoisted(() => [] as { table: string; order: string[] }[])
vi.mock('./supabase.ts', () => {
  const from = (table: string) => {
    const read = { table, order: [] as string[] }
    reads.push(read)
    const q = {
      select: () => q, eq: () => q, in: () => q, is: () => q,
      order: (col: string) => { read.order.push(col); return q },
      range: async () => ({ data: [], error: null }),
      maybeSingle: async () => ({ data: null, error: null }),
      single: async () => ({ data: null, error: null }),
    }
    return q
  }
  return { supabase: { from } }
})
import * as api from './training.ts'

/** Las columnas de una tabla según los tipos generados de la base real */
function columns(table: string): string[] {
  const src = readFileSync('src/data/types.ts', 'utf8')
  const m = src.match(new RegExp(`\\n      ${table}: \\{\\n        Row: \\{\\n([\\s\\S]*?)\\n        \\}`))
  if (!m) throw new Error(`No está la tabla ${table} en types.ts`)
  return [...m[1]!.matchAll(/^\s+(\w+)\??:/gm)].map((x) => x[1]!)
}

beforeEach(() => { reads.length = 0 })

test('las lecturas de entreno solo ordenan por columnas que existen', async () => {
  await Promise.all([
    api.listLinks(), api.listGroups(), api.listPlans(), api.listExercises(),
    api.listSessionLogs('u'), api.listExerciseLogs('u'), api.listClientsSessionLogs(['u']),
    api.sessionTitles(['s']), api.listMessages('k', 'u'), api.getPlan('p').catch(() => null),
  ])
  expect(reads.length).toBeGreaterThan(8)
  for (const r of reads) {
    expect(r.order.length, `${r.table} sin orden: las tandas se solaparían`).toBeGreaterThan(0)
    for (const col of r.order) expect(columns(r.table), `${r.table}.${col}`).toContain(col)
  }
})

test('sin conexión, las lecturas de entreno devuelven lo último guardado', async () => {
  await api.listLinks()
  reads.length = 0
  const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  expect(await api.listLinks()).toEqual([])
  expect(reads).toHaveLength(0)
  onLine.mockRestore()
})
