// Ayudas para los tests del menú desplegable (MenuSelect)
import { screen, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'

type Root = HTMLElement | undefined

export const menu = (name: string, root?: Root) => (root ? within(root) : screen).getByRole('group', { name })

/** Lo que muestra el botón del menú */
export const menuValue = (name: string, root?: Root) => menu(name, root).querySelector('.select-button > span')!.textContent

/** Las opciones del menú, abriéndolo si hace falta */
export async function menuOptions(user: UserEvent, name: string, root?: Root) {
  const button = menu(name, root).querySelector<HTMLButtonElement>('.select-button')!
  if (button.getAttribute('aria-expanded') !== 'true') await user.click(button)
  // Las opciones flotan fuera del grupo; el botón dice cuál es su lista
  const list = document.getElementById(button.getAttribute('aria-controls')!)!
  return [...list.querySelectorAll<HTMLButtonElement>('button')]
}

/** Abre el menú y elige una opción por su texto */
export async function choose(user: UserEvent, name: string, option: string, root?: Root) {
  const found = (await menuOptions(user, name, root)).find((b) => b.textContent === option)
  if (!found) throw new Error(`No hay «${option}» en el menú «${name}»`)
  await user.click(found)
}
