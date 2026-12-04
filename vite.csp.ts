import type { Plugin } from 'vite'

/** La política de contenido de la app publicada. Lista cerrada de a dónde puede conectarse: Supabase, Hugging Face (modelos de detección) y jsDelivr (.wasm de onnxruntime-web). */
export function cspPolicy(supabaseUrl: string): string {
  let supabase = 'https://*.supabase.co'
  try { supabase = new URL(supabaseUrl).origin } catch { /* sin URL válida se queda el comodín de Supabase */ }
  return [
    "default-src 'self'",
    "script-src 'self' 'wasm-unsafe-eval' https://cdn.jsdelivr.net",
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${supabase} https://i.ytimg.com`, // i.ytimg.com: miniaturas de los vídeos de ejercicios
    "font-src 'self'",
    `connect-src 'self' ${supabase} ${supabase.replace('https://', 'wss://')} https://huggingface.co https://*.huggingface.co https://*.hf.co https://cdn.jsdelivr.net`,
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ')
}

/**
 * La política va por <meta>: GitHub Pages no deja poner cabeceras. Solo en la publicada
 * (en desarrollo, Vite necesita scripts en línea).
 */
export function contentSecurityPolicy(supabaseUrl: string): Plugin {
  const content = cspPolicy(supabaseUrl)
  return {
    name: 'muro-csp',
    apply: 'build',
    transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content }, injectTo: 'head-prepend' }],
  }
}
