import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Plugin } from 'vite'
import { ORT_VERSION } from './src/lib/detect/config.ts'

/** Solo los .wasm y scripts de onnxruntime-web en su versión: no cualquier paquete de jsDelivr */
const ORT_CDN = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/`

/** La política de contenido de la app publicada. Lista cerrada de a dónde puede conectarse: Supabase, Hugging Face (modelos de detección), jsDelivr (.wasm de onnxruntime-web) y el almacén de R2 (fotos y vídeos del chat). */
export function cspPolicy(supabaseUrl: string, r2Url = ''): string {
  let supabase = 'https://*.supabase.co'
  try { supabase = new URL(supabaseUrl).origin } catch { /* sin URL válida se queda el comodín de Supabase */ }
  let r2 = ''
  try { r2 = ` ${new URL(r2Url).origin}` } catch { /* sin almacén de R2 todavía */ }
  return [
    "default-src 'self'",
    `script-src 'self' 'wasm-unsafe-eval' ${ORT_CDN}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${supabase} https://i.ytimg.com https://tile.openstreetmap.org${r2}`, // vídeos de ejercicios y mapa de sitios
    `media-src 'self' blob: ${supabase}${r2}`, // vídeos del chat
    "font-src 'self'",
    `connect-src 'self' ${supabase} ${supabase.replace('https://', 'wss://')} https://huggingface.co https://*.huggingface.co https://*.hf.co ${ORT_CDN}${r2}`,
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ')
}

/**
 * Cabeceras de Cloudflare Pages (fichero `_headers`). `frame-ancestors` solo vale en cabecera,
 * no en <meta>: es lo que impide que otra web meta la app en un iframe (clickjacking).
 */
export function securityHeaders(supabaseUrl: string, r2Url = ''): string {
  return [
    '/*',
    `  Content-Security-Policy: ${cspPolicy(supabaseUrl, r2Url)}; frame-ancestors 'none'`,
    '  X-Frame-Options: DENY',
    '  X-Content-Type-Options: nosniff',
    '  Referrer-Policy: strict-origin-when-cross-origin',
    '  Permissions-Policy: camera=(), microphone=(), geolocation=(self), payment=()',
    // Los ficheros de assets llevan un hash en el nombre: no cambian nunca
    '/assets/*',
    '  Cache-Control: public, max-age=31536000, immutable',
    '',
  ].join('\n')
}

/**
 * La política va también por <meta>, por si el servidor no pone cabeceras (GitHub Pages).
 * Solo en la publicada (en desarrollo, Vite necesita scripts en línea).
 */
export function contentSecurityPolicy(supabaseUrl: string, r2Url = ''): Plugin {
  const content = cspPolicy(supabaseUrl, r2Url)
  return {
    name: 'muro-csp',
    apply: 'build',
    transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content }, injectTo: 'head-prepend' }],
    writeBundle: (options) => writeFileSync(join(options.dir ?? 'dist', '_headers'), securityHeaders(supabaseUrl, r2Url)),
  }
}
