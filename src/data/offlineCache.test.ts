import { cached, clearOfflineCache, copies, setCacheOwner } from './offlineCache.ts'

const offline = () => Promise.reject(new TypeError('Failed to fetch'))

beforeEach(() => { localStorage.clear(); setCacheOwner(null) })

test('sin red devuelve la última copia buena', async () => {
  expect(await cached('a', async () => [1, 2])).toEqual([1, 2])
  expect(await cached('a', offline)).toEqual([1, 2])
})

test('sin red y sin copia, el fallo sigue siendo fallo', async () => {
  await expect(cached('b', offline)).rejects.toThrow('Failed to fetch')
})

test('un error del servidor (permisos, etc.) no se tapa con la copia', async () => {
  await cached('c', async () => 'viejo')
  await expect(cached('c', () => Promise.reject(new Error('permission denied')))).rejects.toThrow('permission denied')
})

test('cada cuenta tiene su copia, y salir las borra', async () => {
  setCacheOwner('ana')
  await cached('d', async () => 'de ana')
  setCacheOwner('beto')
  await expect(cached('d', offline)).rejects.toThrow()
  setCacheOwner('ana')
  clearOfflineCache()
  await expect(cached('d', offline)).rejects.toThrow()
})

test('sin conexión no llega a pedir nada si hay copia', async () => {
  await cached('e', async () => 'guardado')
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  const load = vi.fn(offline)
  expect(await cached('e', load)).toBe('guardado')
  expect(load).not.toHaveBeenCalled()
  vi.restoreAllMocks()
})

test('un bloque que no se abrió antes se saca de la lista guardada', async () => {
  await cached('bloques:v1', async () => [{ id: 'x1' }, { id: 'x2' }])
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  const other = () => copies<{ id: string }[]>('bloques:').flat().find((p) => p.id === 'x2')
  expect(await cached('bloque:x2', offline, other)).toEqual({ id: 'x2' })
  vi.restoreAllMocks()
})
