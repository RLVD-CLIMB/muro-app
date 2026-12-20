/** Aviso breve arriba, fuera del árbol de React para que sobreviva a cambiar de pantalla. */
export function toast(text: string) {
  type Toast = HTMLElement & { timer?: number }
  const el: Toast = document.querySelector<Toast>('.toast')
    ?? document.body.appendChild(Object.assign(document.createElement('div'), { className: 'toast' }))
  el.setAttribute('role', 'status')
  el.textContent = text
  requestAnimationFrame(() => el.classList.add('on'))
  clearTimeout(el.timer)
  el.timer = window.setTimeout(() => el.classList.remove('on'), 2600)
}
