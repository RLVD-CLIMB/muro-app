import type { Profile } from './supabase.ts'

const db = vi.hoisted(() => ({ patch: vi.fn(), error: null as { message: string } | null }))
vi.mock('./supabase.ts', () => ({
  supabase: { from: () => ({ update: (p: unknown) => { db.patch(p); return { eq: async () => ({ error: db.error }) } } }) },
}))
const { markSeen, restartGuide, seenSteps } = await import('./guide.ts')

const person = (id: string, guides_seen?: string[]) => ({ id, guides_seen }) as Profile
beforeEach(() => { db.patch.mockClear(); db.error = null })

test('un perfil guardado antes de la guía no sabe qué se ha visto', () => {
  expect(seenSteps(person('u0'))).toBeNull()
})

test('guarda lo nuevo junto a lo que ya había y cuenta al momento, antes de que conteste la base', async () => {
  const p = person('u1', ['muro-bloque'])
  const saving = markSeen(p, ['muro-pasar', 'muro-bloque'])
  expect([...seenSteps(p)!]).toEqual(['muro-bloque', 'muro-pasar'])
  await saving
  expect(db.patch).toHaveBeenCalledWith({ guides_seen: ['muro-bloque', 'muro-pasar'] })
  // El perfil en memoria sigue siendo el de antes: lo siguiente no borra lo anterior
  await markSeen(p, ['crear-tipo'])
  expect(db.patch).toHaveBeenLastCalledWith({ guides_seen: ['muro-bloque', 'muro-pasar', 'crear-tipo'] })
})

test('lo visto por una cuenta no cuenta para otra en el mismo móvil', async () => {
  await markSeen(person('u2', []), ['muro-bloque'])
  expect([...seenSteps(person('u3', []))!]).toEqual([])
})

test('empezar de nuevo lo vacía; si no se puede guardar, lanza y no olvida nada', async () => {
  const p = person('u4', [])
  await markSeen(p, ['muro-bloque'])
  db.error = { message: 'x' }
  await expect(restartGuide('u4')).rejects.toThrow('No se pudo guardar')
  expect([...seenSteps(p)!]).toEqual(['muro-bloque'])
  db.error = null
  await restartGuide('u4')
  expect(db.patch).toHaveBeenLastCalledWith({ guides_seen: [] })
  expect([...seenSteps(p)!]).toEqual([])
})
