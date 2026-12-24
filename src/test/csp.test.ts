import { expect, test } from 'vitest'
import { cspPolicy, securityHeaders } from '../../vite.csp.ts'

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

test('de jsDelivr solo admite onnxruntime-web en su versión fijada, no cualquier paquete', () => {
  const p = cspPolicy('https://abcd.supabase.co')
  const ort = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/'
  for (const d of ['script-src', 'connect-src']) {
    const dir = p.split('; ').find((x) => x.startsWith(d))!
    expect(dir).toContain(ort)
    expect(dir).not.toMatch(/https:\/\/cdn\.jsdelivr\.net( |$)/)
  }
})

test('las fotos y los vídeos del chat salen de su almacén de R2, y solo de ese; sin él, nada cambia', () => {
  const r2 = 'https://cuenta.eu.r2.cloudflarestorage.com', p = cspPolicy('https://abcd.supabase.co', `${r2}/almacen`).split('; ')
  for (const d of ['connect-src', 'img-src', 'media-src']) expect(p.find((x) => x.startsWith(d))!.split(' ')).toContain(r2)
  expect(cspPolicy('https://abcd.supabase.co')).toBe(cspPolicy('https://abcd.supabase.co', ''))
  expect(cspPolicy('https://abcd.supabase.co', 'https:')).not.toMatch(/ https:( |;)/)
})

test('las cabeceras de Cloudflare prohíben meter la app en un iframe y llevan la misma CSP', () => {
  const h = securityHeaders('https://abcd.supabase.co')
  expect(h).toMatch(/^\/\*\n/)
  expect(h).toContain(`Content-Security-Policy: ${cspPolicy('https://abcd.supabase.co')}; frame-ancestors 'none'`)
  expect(h).toContain('X-Frame-Options: DENY')
  expect(h).toContain('X-Content-Type-Options: nosniff')
})
