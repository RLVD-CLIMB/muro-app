import { useState } from 'react'

export const NUEVA_DIRECCION = 'https://spraywall-3sg.pages.dev/'
export const FIN_GITHUB_PAGES = 'sábado 26 de diciembre a las 23:59'
const VISTO = 'spraywall-mudanza-aceptada'

// Solo en la dirección antigua (GitHub Pages): hay que aceptar el aviso en cada apertura de la app
export function MudanzaAviso() {
  const [visto, setVisto] = useState(() => sessionStorage.getItem(VISTO) === '1')
  if (!location.hostname.endsWith('github.io') || visto) return null
  const aceptar = () => { sessionStorage.setItem(VISTO, '1'); setVisto(true) }
  return (
    <div className="sheet-backdrop mudanza-backdrop">
      <div className="sheet mudanza" role="dialog" aria-modal="true" aria-labelledby="mudanza-titulo">
        <h2 id="mudanza-titulo">Spraywall se ha mudado</h2>
        <p>
          Esta dirección dejará de funcionar el <strong>{FIN_GITHUB_PAGES}</strong>. Hasta entonces puedes seguir usándola.
        </p>
        <p>
          Haz clic en la dirección para abrir la nueva página: <a href={NUEVA_DIRECCION}><strong>spraywall-3sg.pages.dev</strong></a>.
          Instálala de nuevo e inicia sesión con tu cuenta de siempre.
        </p>
        <button type="button" className="go" onClick={aceptar}>Aceptar</button>
      </div>
    </div>
  )
}
