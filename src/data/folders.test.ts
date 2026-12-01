export {}

const mock = vi.hoisted(() => {
  const result = { data: null as unknown, error: null as null | { code?: string; message: string } }
  const calls: unknown[][] = []
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const chain: any = new Proxy({}, {
    get: (_t, prop: string) => prop === 'then'
      ? (ok: (v: unknown) => unknown) => Promise.resolve(result).then(ok)
      : (...args: unknown[]) => { calls.push([prop, ...args]); return chain },
  })
  return { result, calls, from: vi.fn((_t: string) => chain) }
})
vi.mock('./supabase.ts', () => ({ supabase: { from: mock.from } }))

const f = await import('./folders.ts')

beforeEach(() => {
  mock.calls.length = 0
  mock.result.data = null
  mock.result.error = null
})

test('el nombre: 1 a 40, sin repetir en otra mayúscula y sin los reservados', () => {
  expect(f.folderNameError('', [])).toBe('El nombre tiene entre 1 y 40 caracteres')
  expect(f.folderNameError('   ', [])).toBe('El nombre tiene entre 1 y 40 caracteres')
  expect(f.folderNameError('a'.repeat(40), [])).toBeNull()
  expect(f.folderNameError('a'.repeat(41), [])).toBe('El nombre tiene entre 1 y 40 caracteres')
  expect(f.folderNameError(' proyectos ', ['Proyectos'])).toBe('Ya tienes una carpeta con ese nombre')
  expect(f.folderNameError('borradores', [])).toBe('Ese nombre está reservado')
  expect(f.folderNameError('FAVORITOS', [])).toBe('Ese nombre está reservado')
  expect(f.folderNameError('Calentar 💪 #1', [])).toBeNull()
})

test('las carpetas llegan con sus bloques, Favoritos primero y luego por nombre', async () => {
  mock.result.data = [
    { id: '2', name: 'Zeta', is_favorites: false, folder_problems: [{ problem_id: 'p1' }] },
    { id: '3', name: 'Alfa', is_favorites: false, folder_problems: null },
    { id: '1', name: 'Favoritos', is_favorites: true, folder_problems: [] },
  ]
  expect(await f.listFolders()).toEqual([
    { id: '1', name: 'Favoritos', isFavorites: true, problemIds: [] },
    { id: '3', name: 'Alfa', isFavorites: false, problemIds: [] },
    { id: '2', name: 'Zeta', isFavorites: false, problemIds: ['p1'] },
  ])
})

test('meter dos veces el mismo bloque no es un error', async () => {
  mock.result.error = { code: '23505', message: 'duplicate' }
  await expect(f.addToFolder('f', 'p')).resolves.toBeUndefined()
  mock.result.error = { message: 'x' }
  await expect(f.addToFolder('f', 'p')).rejects.toThrow('No se pudo guardar')
})

test('crear traduce los errores de la base', async () => {
  mock.result.error = { message: 'Has llegado al máximo de 20 carpetas' }
  await expect(f.createFolder('x')).rejects.toThrow('Has llegado al máximo de 20 carpetas')
  mock.result.error = { code: '23505', message: 'duplicate' }
  await expect(f.createFolder('x')).rejects.toThrow('Ya tienes una carpeta con ese nombre')
})
