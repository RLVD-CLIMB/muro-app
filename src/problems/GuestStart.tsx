import { Link } from 'react-router'
import { TabBar } from '../ui/TabBar.tsx'

/** El inicio de quien no tiene sesión: no pide nada; la ubicación se pide en «Mi rocódromo» */
export function GuestStart() {
  return (
    <main className="narrow guest">
      <h1>Spray<i>wall</i></h1>
      <p>Si estás junto a un muro público, puedes ver algunos de sus bloques sin cuenta.</p>
      <Link className="button" to="/rocodromo">Mi rocódromo</Link>
      <Link className="secondary button-link" to="/login">Entrar o crear cuenta</Link>
      <TabBar />
    </main>
  )
}
