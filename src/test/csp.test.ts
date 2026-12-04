import { expect, test } from 'vitest'
import { cspPolicy } from '../../vite.csp.ts'

test('solo se conecta a la app, a su Supabase, a Hugging Face y a jsDelivr', () => {
  const p = cspPolicy('https://abcd.supabase.co/rest/v1')
  expect(p).toContain("default-src 'self'")
  // wss: el chat del entreno en vivo (Realtime)
  expect(p).toContain('connect-src \'self\' https://abcd.supabase.co wss://abcd.supabase.co https://huggingface.co')
  expect(p).toContain('img-src \'self\' data: blob: https://abcd.supabase.co')
})

test('no permite scripts en línea ni eval, ni plugins, ni cambiar la base de los enlaces', () => {
  const p = cspPolicy('https://abcd.supabase.co')
  const script = p.split('; ').find((d) => d.startsWith('script-src'))!
  expect(script).not.toContain("'unsafe-inline'")
  expect(script).not.toContain("'unsafe-eval'")
  expect(p).toContain("object-src 'none'")
  expect(p).toContain("base-uri 'self'")
})

test('sin una URL válida de Supabase se queda con el comodín de Supabase, no con todo https', () => {
  const p = cspPolicy('')
  expect(p).toContain('https://*.supabase.co')
  expect(p).not.toMatch(/connect-src[^;]* https:(;|$| )/)
})
