import { vi } from 'vitest'

type AuthCallback = (event: string, session: unknown) => void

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

  const maybeSingle = vi.fn(async () => ({ data: state.profile, error: null }))
  const query = { select: vi.fn(() => query), eq: vi.fn(() => query), maybeSingle }

  const client = {
    auth: {
      getSession: vi.fn(async () => ({ data: { session: state.session }, error: null })),
      onAuthStateChange: vi.fn((cb: AuthCallback) => {
        authCallback = cb
        return { data: { subscription: { unsubscribe: vi.fn() } } }
      }),
      signInWithOtp: vi.fn(async () => ({ data: {}, error: null as null | { message: string } })),
      verifyOtp: vi.fn(async () => ({ data: {}, error: null as null | { message: string } })),
      signOut: vi.fn(async () => ({ error: null })),
    },
    from: vi.fn(() => query),
    rpc: vi.fn(async () => ({ data: null as unknown, error: null as null | { message: string } })),
  }

  return {
    client,
    state,
    /** Simula un cambio de sesión (login o logout) como haría Supabase. */
    emitAuth(event: string, session: unknown) {
      state.session = session
      authCallback?.(event, session)
    },
  }
}

export const fakeSession = (userId = 'u1') => ({ user: { id: userId, email: 'yo@test.invalid' }, access_token: 't' })
export const fakeProfile = (over: Record<string, unknown> = {}) => ({
  id: 'u1', display_name: 'Yo', is_admin: false, created_at: '2026-11-27T00:00:00Z', ...over,
})
