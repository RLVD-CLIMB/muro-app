import { createClient } from '@supabase/supabase-js'
import { forgetSession, storedSession } from './storedSession.ts'

const session = (id: string) => JSON.stringify({ access_token: 't', refresh_token: 'r', expires_at: 1, user: { id } })

beforeEach(() => { localStorage.clear(); vi.stubEnv('VITE_SUPABASE_URL', 'https://proyecto.supabase.test') })
afterEach(() => { vi.unstubAllEnvs() })

test('busca donde guarda la librería', () => {
  const { auth } = createClient('https://proyecto.supabase.test', 'k', { auth: { autoRefreshToken: false } })
  localStorage.setItem((auth as unknown as { storageKey: string }).storageKey, session('u1'))
  expect(storedSession()?.user.id).toBe('u1')
  forgetSession()
  expect(storedSession()).toBeNull()
})

test('no coge la de otro proyecto abierto en el mismo navegador', () => {
  localStorage.setItem('sb-otro-auth-token', session('u2'))
  expect(storedSession()).toBeNull()
  forgetSession()
  expect(localStorage.getItem('sb-otro-auth-token')).not.toBeNull()
})

test('si lo guardado está estropeado, es como no tenerla', () => {
  localStorage.setItem('sb-proyecto-auth-token', '{a medias')
  expect(storedSession()).toBeNull()
})
