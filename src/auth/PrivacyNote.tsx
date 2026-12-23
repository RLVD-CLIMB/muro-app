/** En el alta, antes de dar ningún dato */
export function PrivacyNote() {
  return (
    <p className="muted">
      Qué guardamos y para qué: <a href={`${import.meta.env.BASE_URL}privacidad.html`} target="_blank" rel="noreferrer">Política de privacidad</a>
    </p>
  )
}
