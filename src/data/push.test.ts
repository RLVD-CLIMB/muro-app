const db = vi.hoisted(() => ({ remove: vi.fn() }))
vi.mock('./supabase.ts', () => ({ supabase: { from: () => ({ delete: () => ({ eq: db.remove }) }) } }))
const { disablePush } = await import('./push.ts')

afterEach(() => { vi.unstubAllGlobals() })

test('este móvil deja de recibir avisos aunque el servidor no conteste', async () => {
  const unsubscribe = vi.fn(async () => true)
  vi.stubGlobal('PushManager', class {})
  vi.stubGlobal('Notification', class {})
  vi.stubGlobal('navigator', { serviceWorker: { getRegistration: async () => ({ pushManager: { getSubscription: async () => ({ endpoint: 'https://avisos.test/1', unsubscribe }) } }) } })
  db.remove.mockReturnValue(new Promise(() => {}))
  void disablePush()
  await vi.waitFor(() => expect(unsubscribe).toHaveBeenCalled())
  await vi.waitFor(() => expect(db.remove).toHaveBeenCalledWith('endpoint', 'https://avisos.test/1'))
})

export {}
