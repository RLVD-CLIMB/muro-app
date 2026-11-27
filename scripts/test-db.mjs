#!/usr/bin/env node
// Ejecuta las pruebas pgTAP de supabase/tests contra el proyecto Supabase enlazado,
// sin Docker: cada fichero se lanza con `supabase db query` dentro de una transacción
// que termina en ROLLBACK, así que no deja datos.
import { spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'

const dir = 'supabase/tests'
const files = readdirSync(dir).filter((f) => f.endsWith('.test.sql')).sort()
let failed = false

for (const f of files) {
  const file = join(dir, f)
  console.log(`\n=== ${file}`)
  const r = spawnSync('npx', ['supabase', 'db', 'query', '--remote', '--yes', '--output-format', 'json', '-f', file], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const out = r.stdout ?? ''
  const start = out.indexOf('{')
  let json
  try {
    json = JSON.parse(out.slice(start))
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

console.log(failed ? '\nFALLAN pruebas de base de datos' : '\nTodas las pruebas de base de datos pasan')
process.exit(failed ? 1 : 0)
