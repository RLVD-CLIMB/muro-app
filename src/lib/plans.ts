export type Plan = 'basica' | 'entrenamiento' | 'entrenador' | 'sitio'

export const PLANS: { id: Plan; name: string; hint: string }[] = [
  { id: 'basica', name: 'Básica', hint: 'Crear bloques y salir en Comunidad' },
  { id: 'entrenamiento', name: 'Entrenamiento', hint: 'Autoentrenamiento o con entrenador' },
  { id: 'entrenador', name: 'Entrenador', hint: 'Herramientas de entrenador' },
  { id: 'sitio', name: 'Administrador de sitio', hint: 'Crear y gestionar sitios' },
]

/** Lo que se enseña en la lista de usuarios: los añadidos, o la Básica sola */
export function planSummary(plans: readonly Plan[]): string {
  const extra = PLANS.filter((p) => p.id !== 'basica' && plans.includes(p.id)).map((p) => p.name)
  return extra.join(' · ') || (plans.includes('basica') ? 'Básica' : 'Cuenta gratuita')
}
