import { BackLink } from '../ui/BackLink.tsx'
import qrcode from 'qrcode-generator'
import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { listSites, listWallCodes, spacedCode } from '../data/sites.ts'
import { listVersions } from '../data/adminApi.ts'

/** Lo que abre el QR: «Tu rocódromo» con el código ya puesto */
const codeUrl = (code: string) => `${location.origin}${import.meta.env.BASE_URL}rocodromo?codigo=${code}`

function qrImage(text: string): string {
  const qr = qrcode(0, 'M')
  qr.addData(text)
  qr.make()
  return qr.createDataURL(8, 16)
}

type Poster = { site: string; wall: string; code: string }

/** `/admin/paredes/cartel/:versionId`: el cartel del código, para imprimir o guardar en PDF */
export default function PosterPage() {
  const { versionId } = useParams()
  const [state, setState] = useState<Poster | null | 'failed'>()

  useEffect(() => {
    let alive = true
    Promise.all([listVersions(), listSites(), listWallCodes()]).then(([versions, sites, codes]) => {
      const wall = versions.find((v) => v.id === versionId)
      const code = codes.find((c) => c.version_id === versionId)?.code
      if (alive) setState(wall && code ? { wall: wall.name, code, site: sites.find((s) => s.id === wall.site_id)?.name ?? '' } : null)
    }, () => { if (alive) setState('failed') })
    return () => { alive = false }
  }, [versionId])

  return (
    <main className="narrow poster-page">
      <div className="nav-top no-print"><BackLink to="/admin/paredes" label="Sitios y paredes" /></div>
      {state === undefined && <p className="muted" aria-busy="true">Cargando…</p>}
      {state === 'failed' && <p role="alert" className="error">No se pudo cargar el cartel</p>}
      {state === null && <p>Esta pared no tiene código.</p>}
      {state && state !== 'failed' && (
        <>
          <article className="poster">
            <p>Spray<i>wall</i> · {state.wall}</p>
            <h1>{state.site}</h1>
            <p>Con la Básica, abre Spraywall, toca «Tengo un código» y escanea o escribe:</p>
            <img src={qrImage(codeUrl(state.code))} alt="Código QR de la pared" width="240" height="240" />
            <p className="wall-code">{spacedCode(state.code)}</p>
            <p>Código de esta pared · cambia cuando se monte una nueva</p>
          </article>
          <button type="button" className="no-print" onClick={() => window.print()}>Imprimir o guardar PDF</button>
        </>
      )}
    </main>
  )
}
