// Secretos (solo en Supabase, nunca en el repositorio): R2_URL, R2_KEY_ID, R2_SECRET. Guía: docs/almacen-r2.md
import { createClient } from '@supabase/supabase-js'
import { handle, type Deps } from './handle.ts'

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void }
const env = (k: string) => Deno.env.get(k) ?? ''
const key = (k: string) => JSON.parse(env(k)).default as string
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST' }

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const open = (k: string, headers = {}) => createClient(env('SUPABASE_URL'), k, { global: { headers }, auth: { persistSession: false } })
  // Con la sesión de quien llama: la base comprueba quién es y qué puede
  const user = open(key('SUPABASE_PUBLISHABLE_KEYS'), { Authorization: req.headers.get('Authorization') ?? '' }), admin = open(key('SUPABASE_SECRET_KEYS'))
  const res = await handle(await req.json().catch(() => null), {
    user: ((name, args) => user.rpc(name, args)) as Deps['user'], admin: ((name, args) => admin.rpc(name, args)) as Deps['admin'],
    r2: { url: env('R2_URL').replace(/\/+$/, ''), keyId: env('R2_KEY_ID'), secret: env('R2_SECRET') },
    later: (p) => EdgeRuntime.waitUntil(p),
  })
  for (const [k, v] of Object.entries(cors)) res.headers.set(k, v)
  return res
})
