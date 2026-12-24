import { BLOCKED_MESSAGE } from '../auth/tries.ts'

const rpc = vi.hoisted(() => vi.fn())
vi.mock('./supabase.ts', () => ({ supabase: { rpc } }))
const { redeemWallCode } = await import('./sites.ts')

test.each([
  [{ code: 'P0001', message: 'Demasiados intentos, prueba más tarde' }, BLOCKED_MESSAGE],
  [{ code: '42501', message: 'Hace falta la Básica para entrar en una pared privada' }, 'Hace falta la Básica para entrar en una pared privada'],
  [{ code: '42501', message: 'permission denied for function redeem_wall_code' }, 'No se pudo comprobar el código'],
  [{ code: '', message: 'TypeError: Failed to fetch' }, 'No se pudo comprobar el código'],
])('al meter un código solo se leen los avisos de la app, no los técnicos (%#)', async (error, shown) => {
  rpc.mockResolvedValueOnce({ data: null, error })
  await expect(redeemWallCode('123456')).rejects.toThrow(new Error(shown))
})
