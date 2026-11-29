#!/usr/bin/env node
// Ejecuta las pruebas pgTAP de supabase/tests contra el proyecto Supabase enlazado,
// sin Docker. Cada *.test.sql se lanza con `supabase db query` dentro de una
// transacción así:  BEGIN → fixture.sql → pruebas → runtests() → ROLLBACK,
// de modo que no deja datos en la base.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = 'supabase/tests'
const fixture = readFileSync(join(dir, 'fixture.sql'), 'utf8')
const only = process.argv.slice(2)
const files = readdirSync(dir)
  .filter((f) => f.endsWith('.test.sql') && (only.length === 0 || only.some((o) => f.includes(o))))
  .sort()
const tmp = mkdtempSync(join(tmpdir(), 'muro-test-db-'))
let failed = false

for (const f of files) {
  const sql = [
    'begin;',
    fixture,
    readFileSync(join(dir, f), 'utf8'),
    '-- Los usuarios de prueba necesitan poder llamar a las funciones auxiliares',
    'grant usage on schema tests to anon, authenticated;',
    'grant execute on all functions in schema tests to anon, authenticated;',
    "select * from runtests('tests'::name);",
    'rollback;',
  ].join('\n')
  const file = join(tmp, f)
  writeFileSync(file, sql)
  console.log(`\n=== ${join(dir, f)}`)
  const r = spawnSync('npx', ['supabase', 'db', 'query', '--remote', '--yes', '--output-format', 'json', '-f', file], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const out = r.stdout ?? ''
  let json
  try {
    json = JSON.parse(out.slice(out.indexOf('{')))
  } catch {
    console.error(r.stderr || out)
    failed = true
    continue
  }
  if (json.error || r.status !== 0) {
    console.error('ERROR:', JSON.stringify(json.error ?? json, null, 2))
    failed = true
    continue
  }
  const lines = (json.rows ?? []).map((row) => String(Object.values(row)[0]))
  for (const l of lines) console.log(l)
  if (lines.length === 0 || lines.some((l) => /^\s*not ok/.test(l) || /^\s*# Looks like/.test(l))) failed = true
}

rmSync(tmp, { recursive: true, force: true })
console.log(failed ? '\nFALLAN pruebas de base de datos' : '\nTodas las pruebas de base de datos pasan')
process.exit(failed ? 1 : 0)
