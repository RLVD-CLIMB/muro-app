import { vi } from 'vitest'

type AuthCallback = (event: string, session: unknown) => void
type Err = null | { message: string; code?: string }

/**
 * Cliente Supabase falso para las pruebas de interfaz.
 * Uso: vi.mock('../data/supabase.ts', () => ({ supabase: fake.client }))
 */
export function createFakeSupabase() {
  let authCallback: AuthCallback | null = null
  const state = {
    session: null as unknown,
    profile: null as unknown,
  }

  const maybeSingle = vi.fn(async () => ({ data: state.profile, error: null as Err }))
  const order = vi.fn(async () => ({ data: [], error: null }))
  const query = { select: vi.fn(() => query), eq: vi.fn(() => query), maybeSingle, order }

  const emitAuth = (event: string, session: unknown) => {
    state.session = session
    authCallback?.(event, session)
  }

  const client = {
    auth: {
      getSession: vi.fn(async () => ({ data: { session: state.session }, error: null })),
      onAuthStateChange: vi.fn((cb: AuthCallback) => {
        authCallback = cb
        return { data: { subscription: { unsubscribe: vi.fn() } } }
      }),
      signInWithPassword: vi.fn(async (_creds: { email: string; password: string }) => ({ data: {}, error: null as Err })),
      signUp: vi.fn(async (_creds: { email: string; password: string }) => ({ data: {}, error: null as Err })),
      resetPasswordForEmail: vi.fn(async (_email: string, _opts?: unknown) => ({ data: {}, error: null as Err })),
      signInWithOAuth: vi.fn(async (_args: unknown) => ({ data: {}, error: null as Err })),
      resend: vi.fn(async (_args: unknown) => ({ data: {}, error: null as Err })),
      verifyOtp: vi.fn(async (_args: unknown) => ({ data: {}, error: null as Err })),
      updateUser: vi.fn(async (_attrs: unknown) => ({ data: {}, error: null as Err })),
      signOut: vi.fn(async () => ({ error: null })),
    },
    from: vi.fn(() => query),
    rpc: vi.fn(async (_fn: string, _args?: unknown) => ({ data: null as unknown, error: null as Err })),
  }

  /** El perfil propio se lee con my_profile(): va aparte para que cada prueba pueda cambiar `client.rpc` entero */
  const supabase = {
    ...client,
    rpc: async (fn: string, args?: unknown) => {
      if (fn !== 'my_profile') return args === undefined ? client.rpc(fn) : client.rpc(fn, args)
      const { data, error } = await maybeSingle()
      return { data: data ? [data] : [], error }
    },
  }
  return { client, supabase, state, emitAuth, maybeSingle }
}

export const fakeSession = (userId = 'u1') => ({ user: { id: userId, email: 'yo@test.invalid' }, access_token: 't' })
export const fakeProfile = (over: Record<string, unknown> = {}) => ({
  id: 'u1', display_name: 'Yo', is_admin: false, created_at: '2026-11-27T00:00:00Z', ...over,
})
