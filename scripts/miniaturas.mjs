// Las miniaturas de las listas de Entreno, hechas con la propia figura 3D: src/training/anim/figure/mini/*.webp
// Con la app en marcha: PLAYWRIGHT=<ruta a playwright-core> CHROME=<ejecutable> node scripts/miniaturas.mjs http://localhost:5173 [ids…]
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright-core')
const [url, ...only] = process.argv.slice(2)
const figure = new URL('../src/training/anim/figure/', import.meta.url).pathname
const ids = only.length ? only : readdirSync(`${figure}clips`).map((f) => f.replace('.bin', ''))
/** En qué momento del movimiento se entiende mejor (de 0 a 1); si no se dice, a la mitad */
const AT = { zancada: 0.25, bloque: 0.25, balanceo: 0.75, trapecio: 0.25 }
mkdirSync(`${figure}mini`, { recursive: true })

const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--enable-gpu', '--ignore-gpu-blocklist'] })
let bytes = 0
await Promise.all([0, 1, 2, 3].map(async (lane) => {
  const page = await browser.newPage({ viewport: { width: 400, height: 400 } })
  await page.goto(url)
  for (const id of ids.filter((_, i) => i % 4 === lane)) {
    const data = await page.evaluate(async ([id, at]) => {
      const { play } = await import('/src/training/anim/figure/figure.ts')
      const host = document.createElement('div')
      host.style.cssText = 'position:fixed;inset:0 auto auto 0;width:180px;height:180px'
      document.body.append(host)
      const player = await play(host, id, new AbortController().signal, { still: true, at, fill: true, onLoop() {}, onLost() {} })
      const canvas = host.querySelector('canvas')
      canvas.dispatchEvent(new Event('copia')) // vuelve a dibujar: el lienzo solo se puede leer justo después
      const out = canvas.toDataURL('image/webp', 0.82)
      player.stop()
      host.remove()
      return out
    }, [id, AT[id] ?? 0.5])
    const file = Buffer.from(data.split(',')[1], 'base64')
    bytes += file.length
    writeFileSync(`${figure}mini/${id}.webp`, file)
  }
}))
await browser.close()
console.log(`${ids.length} miniaturas, ${Math.round(bytes / 1024)} KB`)
