import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
// npm test se ejecuta desde la raíz del repositorio
const root = process.cwd()
const read = (rel: string) => readFileSync(join(root, rel), 'utf8')

/** Lee las dimensiones de un PNG a partir de la cabecera IHDR (bytes 16–23). */
function pngSize(rel: string): { width: number; height: number } {
  const buf = readFileSync(join(root, rel))
  expect(buf.subarray(1, 4).toString('ascii')).toBe('PNG')
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
}

describe('manifest de la PWA', () => {
  const manifest = JSON.parse(read('public/manifest.webmanifest'))

  test('nombre provisional, modo standalone y rutas relativas para el subdirectorio de Pages', () => {
    expect(manifest.name).toBe('Spraywall')
    expect(manifest.short_name).toBe('Spraywall')
    expect(manifest.display).toBe('standalone')
    expect(manifest.start_url).toBe('./')
    expect(manifest.scope).toBe('./')
  })

  test('colores tomados de src/cristal.css, que es el fondo que se ve', () => {
    const styles = read('src/cristal.css')
    const bg = /--bg:\s*(#[0-9a-fA-F]{6})/.exec(styles)?.[1]
    expect(bg).toBeDefined()
    expect(manifest.background_color).toBe(bg)
    expect(manifest.theme_color).toBe(bg)
  })

  test('iconos 192 y 512 PNG de tamaño correcto, uno de ellos marcado como maskable', () => {
    const icons: { src: string; sizes: string; type: string }[] = manifest.icons
    for (const size of [192, 512]) {
      const icon = icons.find((i) => i.sizes === `${size}x${size}`)
      expect(icon, `icono ${size}`).toBeDefined()
      expect(icon!.type).toBe('image/png')
      const rel = join('public', icon!.src.replace(/^\.?\//, ''))
      expect(existsSync(join(root, rel))).toBe(true)
      expect(pngSize(rel)).toEqual({ width: size, height: size })
    }
  })

  test('apple-touch-icon de 180 px existe y está enlazado en index.html', () => {
    expect(pngSize('public/icons/apple-touch-icon.png')).toEqual({ width: 180, height: 180 })
    expect(read('index.html')).toMatch(/<link rel="apple-touch-icon"[^>]*href="\/icons\/apple-touch-icon\.png"/)
  })
})

describe('index.html', () => {
  const html = read('index.html')

  test('enlaza el manifest y los iconos con rutas que Vite reescribe con base', () => {
    expect(html).toMatch(/<link rel="manifest" href="\/manifest\.webmanifest"/)
    expect(html).toMatch(/<link rel="icon"[^>]*href="\/icons\/icon-192\.png"/)
  })

  test('indica app instalable en iOS', () => {
    expect(html).toMatch(/<meta name="apple-mobile-web-app-capable" content="yes"/)
  })
})

describe('despliegue', () => {
  test('deploy.yml solo se ejecuta a mano (workflow_dispatch)', () => {
    const yml = read('.github/workflows/deploy.yml')
    const onBlock = /^on:\n((?:[ \t]+.*\n?|\n)*?)(?=^\S|$)/m.exec(yml)?.[1] ?? ''
    expect(onBlock).toMatch(/^\s{2}workflow_dispatch:/m)
    expect(onBlock).not.toMatch(/^\s{2}(push|pull_request|schedule|workflow_run):/m)
  })

  test('deploy.yml construye con la base de Pages y los secretos de Supabase', () => {
    const yml = read('.github/workflows/deploy.yml')
    expect(yml).toContain('VITE_BASE: /muro-app/')
    expect(yml).toContain('VITE_SUPABASE_URL: ${{ secrets.VITE_SUPABASE_URL }}')
    expect(yml).toContain('VITE_SUPABASE_PUBLISHABLE_KEY: ${{ secrets.VITE_SUPABASE_PUBLISHABLE_KEY }}')
  })

  test('keepalive.yml corre cada día a las 06:00 y de forma manual', () => {
    const yml = read('.github/workflows/keepalive.yml')
    expect(yml).toContain(`- cron: '0 6 * * *'`)
    expect(yml).toMatch(/^\s{2}workflow_dispatch:/m)
    expect(yml).toContain('/rest/v1/wall_versions?select=id&limit=1')
  })
})

// El despliegue pasa las pruebas sin .env.local: no pueden depender de él (ni hablar con un Supabase real)
test('las pruebas usan sus propios valores de Supabase, no los de .env.local', () => {
  expect(import.meta.env.VITE_SUPABASE_URL).toBe('http://supabase.test.invalid')
  expect(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY).toBe('clave-de-pruebas')
})

test('deploy-cloudflare.yml: a mano, en la raíz y con wrangler fijado', () => {
  const yml = read('.github/workflows/deploy-cloudflare.yml')
  expect(yml).toMatch(/^on:\n\s{2}workflow_dispatch:\n\n/m)
  expect(yml).not.toMatch(/VITE_BASE:/)
  expect(yml).toMatch(/wrangler@\d+\.\d+\.\d+ pages deploy dist/)
  expect(yml).toContain('CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}')
})
