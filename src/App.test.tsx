import { render, screen } from '@testing-library/react'
import { createFakeSupabase } from './test/fakeSupabase.ts'

const fake = vi.hoisted(() => ({ current: null as ReturnType<typeof createFakeSupabase> | null }))
vi.mock('./data/supabase.ts', () => ({
  get supabase() {
    return fake.current!.client
  },
}))

const { default: App } = await import('./App.tsx')

test('sin sesión, la app arranca en el muro público con opción de entrar', async () => {
  fake.current = createFakeSupabase()
  render(<App />)
  expect(await screen.findByRole('heading', { name: 'Spraywall' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Entrar' })).toBeInTheDocument()
})
