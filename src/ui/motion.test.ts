import { direction, placeOf } from './motion.ts'

const go = (from: string, to: string) => direction(placeOf(new URL(from, 'https://x')), placeOf(new URL(to, 'https://x')))

test('abrir una conversación entra como una pantalla, y volver sale', () => {
  expect(go('/entreno?tab=hoy', '/entreno?tab=entrenador')).toBe('push')
  expect(go('/entreno?tab=entrenador', '/entreno?tab=hoy')).toBe('pop')
  expect(go('/entreno?tab=entrenador', '/entreno?tab=entrenador&con=k')).toBe('push')
  expect(go('/entreno?tab=mensajes', '/entreno/clientes/c?ver=chat')).toBe('push')
  expect(go('/entreno/clientes/c', '/entreno/clientes/c?ver=chat')).toBe('push')
  expect(go('/entreno/clientes/c?ver=chat', '/entreno?tab=mensajes')).toBe('pop')
  // Los demás apartados siguen cambiando sin movimiento
  expect(go('/entreno?tab=hoy', '/entreno?tab=marcas')).toBeNull()
})
