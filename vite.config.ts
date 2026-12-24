/// <reference types="vitest/config" />
import { copyFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { contentSecurityPolicy } from './vite.csp.ts'

/**
 * Los .wasm de onnxruntime-web no se publican en dist/: la app los pide al CDN
 * (ort.env.wasm.wasmPaths en los workers, con la misma versión que ORT_VERSION).
 */
function omitOnnxWasm(): Plugin {
  return {
    name: 'muro-omit-onnx-wasm',
    apply: 'build',
    generateBundle(_options, bundle) {
      for (const name of Object.keys(bundle)) {
        if (name.endsWith('.wasm')) delete bundle[name]
      }
    },
  }
}

/**
 * GitHub Pages sirve 404.html para cualquier ruta; una copia de index.html deja que el router de la app resuelva la ruta.
 * En la raíz (Cloudflare Pages) no se copia: sin 404.html, Cloudflare ya responde index.html con estado 200.
 */
function spaFallbackFor404(base: string): Plugin {
  return {
    name: 'muro-spa-404',
    apply: 'build',
    writeBundle(options) {
      if (base === '/') return
      const dir = options.dir ?? 'dist'
      copyFileSync(join(dir, 'index.html'), join(dir, '404.html'))
    },
  }
}

/**
 * Lista de ficheros que el service worker guarda al instalarse, para que todas las pantallas abran sin conexión
 * (los trozos de código de cada ruta solo se piden al entrar en ella). Quedan fuera los pesados que solo usa el admin:
 * conversión de fotos HEIC y los workers de detección. También la figura 3D y lo que reduce los vídeos: se guardan al usarlos.
 */
function precacheList(): Plugin {
  return {
    name: 'muro-precache-list',
    apply: 'build',
    writeBundle(options, bundle) {
      const files = Object.keys(bundle).filter((f) => /^assets\/.*\.(js|css|woff2)$/.test(f) && !/heic-to|\.worker-|\/(figure|compress)-/.test(f))
      writeFileSync(join(options.dir ?? 'dist', 'precache.json'), JSON.stringify(files))
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  // En GitHub Pages el sitio vive en /<repo>/; en Cloudflare Pages y en local, en la raíz.
  const base = env.VITE_BASE || '/'
  return {
    base,
    plugins: [react(), omitOnnxWasm(), spaFallbackFor404(base), precacheList(), contentSecurityPolicy(env.VITE_SUPABASE_URL ?? '', env.VITE_R2_ORIGIN)],
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: ['./src/test/setup.ts'],
      include: ['src/**/*.test.{ts,tsx}', 'supabase/functions/**/*.test.ts'],
      // Valores falsos que ganan a .env.local: las pruebas pasan en una copia limpia (el
      // despliegue) y no pueden llegar a un Supabase de verdad
      env: { VITE_SUPABASE_URL: 'http://supabase.test.invalid', VITE_SUPABASE_PUBLISHABLE_KEY: 'clave-de-pruebas' },
    },
  }
})
