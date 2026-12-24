import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { managedSiteIds, seenManageRequest, withdrawManageRequest, type ManageRequest } from '../data/manageRequests.ts'
import { shortDay } from '../lib/today.ts'
import { ask } from '../ui/ask.ts'

const Lane = ({ title, hint, tag, tone }: { title: string; hint: string; tag: string; tone?: string }) => (
  <li><span className="switch-row"><span className="txt">{title}<small>{hint}</small></span><span className={tone ? `vis-tag ${tone}` : 'vis-tag'}>{tag}</span></span></li>
)

/** Lo pedido para llevar un rocódromo que ya está en la app: esperando, o que no */
export function ManageView({ request }: { request: ManageRequest }) {
  const navigate = useNavigate()
  const [taken, setTaken] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const waiting = request.state === 'pendiente'

  useEffect(() => {
    if (waiting) managedSiteIds().then((ids) => setTaken(ids.has(request.siteId)), () => {})
    else if (!request.seenAt) void seenManageRequest(request.id)
  }, [waiting, request])

  async function withdraw() {
    if (!await ask('¿Retirar la solicitud?', 'Retirar')) return
    setBusy(true)
    setError(null)
    try {
      await withdrawManageRequest(request.id)
      await navigate('/', { replace: true })
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <main className="narrow sitios mi-sitio">
      <h1>{request.site}</h1>
      {waiting ? (
        <>
          <p className="muted">Enviado el {shortDay(request.createdAt)}</p>
          <h2 className="grupo-titulo" id="como-va">Cómo va</h2>
          <ul className="grupo estado" aria-labelledby="como-va">
            <Lane title="Tu solicitud" hint={taken === null ? 'Tienen que aceptarla' : taken ? 'Tiene que aceptarla quien ya lo lleva' : 'Tiene que aceptarla quien administra la app'} tag="Esperando" tone="priv" />
            <Lane title="Tu suscripción" hint="Se activa cuando te acepten" tag="Sin activar" />
          </ul>
          <div className="card"><strong>Mientras tanto, ya estás dentro</strong><p className="muted">Puedes usar la app con la cuenta gratuita. Aquí verás la respuesta.</p></div>
          {error && <p role="alert" className="error">{error}</p>}
          <Link className="button ancho" to="/">Ir a la app</Link>
          <button type="button" className="link ancho" disabled={busy} onClick={() => void withdraw()}>Retirar la solicitud</button>
        </>
      ) : (
        <>
          <div className="card"><strong>No te han aceptado</strong><p className="muted">Tu cuenta sigue igual. Si crees que es un error, habla con quien lleva el rocódromo.</p></div>
          <Link className="button ancho" to="/elegir-cuenta?rocodromo">Elegir otro rocódromo</Link>
        </>
      )}
    </main>
  )
}
