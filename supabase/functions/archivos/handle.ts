// Direcciones temporales para subir y ver las fotos y los vídeos del chat en R2.
// Quién puede qué lo decide la base (20270122100000_chat_archivos.sql); aquí solo se firma lo que ella admite.
import { AwsV4Signer } from 'aws4fetch'

type Rpc = (name: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>
export type Deps = {
  /** La base con la sesión de quien llama, y la base sin límites (solo para limpiar) */
  user: Rpc; admin: Rpc
  /** `url` termina en el nombre del almacén */
  r2: { url: string; keyId: string; secret: string }
  later(p: Promise<unknown>): void
  fetch?: typeof fetch; now?: number
}
type Wanted = { n: number; kind: string; type: string; bytes: number }

const UPLOAD_S = 15 * 60, HALF_DAY = 12 * 3600, DAY = 24 * 3600
/** Los «no» que la base da a propósito. Lo demás es un tropiezo, y se puede volver a intentar */
const REFUSALS = ['P0001', '22023', '42501', '23505']

class Refused extends Error {
  code?: string
  constructor(e: { code?: string; message: string }) { super(e.message); this.code = e.code }
}

export async function handle(body: unknown, { user, admin, r2, later, fetch: web = fetch, now = Date.now() }: Deps): Promise<Response> {
  const no = (status: number, message: string, code?: string) => Response.json({ code, message }, { status })
  if (!r2.url || !r2.keyId || !r2.secret) return no(503, 'Las fotos y los vídeos aún no están activados')

  const ask = async (rpc: Rpc, name: string, args?: Record<string, unknown>) => {
    const { data, error } = await rpc(name, args)
    if (error) throw new Refused(error)
    return data
  }
  const sign = async (method: string, path: string, seconds: number, headers?: Record<string, string>, at = now) => (await new AwsV4Signer({
    method, url: `${r2.url}/${path}?X-Amz-Expires=${seconds}`, headers, accessKeyId: r2.keyId, secretAccessKey: r2.secret,
    service: 's3', region: 'auto', signQuery: true, allHeaders: true, datetime: new Date(at).toISOString().replace(/[:-]|\.\d{3}/g, ''),
  }).sign()).url.href

  async function clean() {
    let total = 0
    for (let round = 0; round < 20; round++) { // la base los da de 50 en 50
      const paths = await ask(admin, 'chat_files_to_clean') as string[]
      const gone = (await Promise.all(paths.map(async (p) => {
        const ok = await web(await sign('DELETE', p, 60), { method: 'DELETE' }).then((r) => r.ok || r.status === 404, () => false)
        return ok ? [p] : []
      }))).flat()
      if (gone.length) await ask(admin, 'forget_chat_files', { paths: gone })
      total += gone.length
      if (paths.length < 50 || gone.length < paths.length) break
    }
    return total
  }
  // No hay nada programado: limpia cada subida y cada vez que se abre un chat con archivos
  const cleanLater = () => later(clean().catch(() => { /* la siguiente lo vuelve a intentar */ }))

  const b = (body ?? {}) as { do?: string; message_id?: string; coach_id?: string; client_id?: string; files?: Wanted[]; paths?: string[] }
  try {
    if (b.do === 'subir' && Array.isArray(b.files)) {
      const { files } = b
      const reserve = () => ask(user, 'reserve_chat_files', { m: b.message_id, coach: b.coach_id, client: b.client_id, files }) as Promise<{ n: number; kind: string; path: string }[]>
      // Con el tope lleno puede haber algo recién eliminado que aún cuenta
      const places = await reserve().catch(async (e) => { if (e.code !== 'P0001') throw e; await clean(); return reserve() })
      cleanLater()
      return Response.json(await Promise.all(places.map(async (p) => {
        const f = files.find((x) => x.n === p.n && x.kind === p.kind)!
        return { ...p, url: await sign('PUT', p.path, UPLOAD_S, { 'content-type': f.type, 'content-length': String(f.bytes) }) }
      })))
    }
    if (b.do === 'ver' && Array.isArray(b.paths) && b.paths.length <= 200) {
      const mine = await ask(user, 'chat_files_to_see', { paths: b.paths }) as string[]
      cleanLater()
      // La firma cambia cada 12 h, no cada vez: así el móvil reconoce la foto que ya tiene
      const at = Math.floor(now / 1000 / HALF_DAY) * HALF_DAY * 1000
      return Response.json(Object.fromEntries(await Promise.all(mine.map(async (p) => [p, await sign('GET', p, DAY + HALF_DAY, undefined, at)]))))
    }
    if (b.do === 'limpiar') return Response.json({ borrados: await clean() })
    return no(400, 'Petición no válida')
  } catch (e) {
    return e instanceof Refused && REFUSALS.includes(e.code ?? '') ? no(400, e.message, e.code) : no(500, 'No se pudo preparar el archivo')
  }
}
