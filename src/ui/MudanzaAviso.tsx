export const NUEVA_DIRECCION = 'https://spraywall-3sg.pages.dev/'

// Solo en la dirección antigua (GitHub Pages): invita a pasarse a la nueva
export function MudanzaAviso() {
  if (!location.hostname.endsWith('github.io')) return null
  return (
    <a className="mudanza" href={NUEVA_DIRECCION}>
      Spraywall se ha mudado a <strong>spraywall-3sg.pages.dev</strong>. Haz clic en la dirección para abrir la nueva
      página, instálala de nuevo e inicia sesión con tu cuenta de siempre.
    </a>
  )
}
