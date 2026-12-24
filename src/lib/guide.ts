// La guía de cada pantalla: qué dice cada aviso, a qué apunta y dónde se coloca.

export type GuideScreen = 'muro' | 'crear' | 'comunidad' | 'perfil' | 'atleta' | 'entrenador' | 'sitio'
/** `at`: a qué apunta (si hay varios, al conjunto). `pad`: aire alrededor. `box`: solo un cuadrado, con su lado y lo que se aparta del centro. */
export type GuideStep = { id: string; at: string; round: number; pad?: number; box?: [side: number, dx: number, dy: number]; title: string; text: string }

const g = (name: string) => `[data-guia="${name}"]`

export const GUIDE: Record<GuideScreen, GuideStep[]> = {
  muro: [
    { id: 'muro-bloque', at: '.browser-wall [data-hold]', pad: 24, round: 22, title: 'Lee el bloque', text: 'Sales en la S verde y acabas en la T roja. Azul, para las manos; amarillo a rayas, para los pies.' },
    { id: 'muro-pasar', at: g('pasar'), round: 32, title: 'Pasa de bloque', text: 'Con las flechas o deslizando la ficha a los lados. Toca el nombre para verlo entero.' },
    { id: 'muro-buscar', at: '.pcard .grip', round: 14, title: 'Busca el tuyo', text: 'Sube la ficha para filtrar por grado, ver la lista o pedir uno al azar.' },
    { id: 'muro-hecho', at: g('hecho'), round: 32, title: 'Apúntalo', text: 'Cuando lo hagas, toca aquí y queda en tu progreso.' },
  ],
  crear: [
    { id: 'crear-tipo', at: '.role-bar button', round: 16, title: 'Di qué presa es', text: 'Elige Salida, Mano, Pie o Top antes de tocar el muro.' },
    { id: 'crear-tocar', at: '.editor .wall-viewer', box: [150, -24, 8], round: 28, title: 'Tócala en el muro', text: 'Otro toque la quita. Un doble toque acerca el muro y otro vuelve a la pared entera.' },
    { id: 'crear-guardar', at: g('guardar'), round: 24, title: 'Guárdalo', text: 'Con una salida y un top ya puedes ponerle nombre y grado.' },
  ],
  comunidad: [
    { id: 'comunidad-mes', at: '.me-card', round: 24, title: 'Tu mes', text: 'Cada bloque da puntos según su grado. El día 1 todos empiezan de cero.' },
    { id: 'comunidad-reto', at: g('reto'), round: 26, title: 'Ponte un reto', text: 'Uno por semana, mes o año. Solo lo ves tú.' },
    { id: 'comunidad-reyes', at: '.king', round: 24, title: 'Los reyes', text: 'El rey de un bloque es quien más veces lo ha hecho en 90 días.' },
  ],
  perfil: [
    { id: 'perfil-sitio', at: '.mi-roco', round: 24, title: 'Tu rocódromo', text: 'Cámbialo cuando escales en otro. Con el código de una pared privada, se añade.' },
    { id: 'perfil-progreso', at: g('progreso'), round: 24, title: 'Tu progreso', text: 'Se rellena solo con cada «¡Hecho!» que apuntas.' },
    { id: 'perfil-guia', at: g('otra-vez'), round: 18, title: 'La guía está aquí', text: 'Si te saltas algo, puedes volver a verla cuando quieras.' },
  ],
  atleta: [
    { id: 'atleta-empezar', at: g('empezar'), round: 24, title: 'Empieza por aquí', text: 'Unas preguntas y tienes un plan. También puedes hacer el tuyo o usar el de tu entrenador.' },
    { id: 'atleta-plan', at: g('plan'), round: 26, title: 'Tu semana', text: 'En Plan ves cada día y puedes mover una sesión si no te viene bien.' },
    { id: 'atleta-marcas', at: g('marcas'), round: 26, title: 'Tus marcas', text: 'Apunta tus tests y verás si mejoras. Los pesos del plan salen de ahí.' },
  ],
  entrenador: [
    { id: 'entrenador-hoy', at: '[data-guia="avisos"] .hoy-box', round: 24, title: 'Lo que te espera', text: 'Mensajes, molestias, sesiones saltadas y planes que se acaban, en una pantalla.' },
    { id: 'entrenador-clientes', at: g('clientes'), round: 26, title: 'Tus clientes', text: 'Invita a alguien de la app. Cuando acepte, verás su plan y sus marcas.' },
    { id: 'entrenador-planes', at: g('planes'), round: 26, title: 'Tus planes', text: 'Hazlo una vez y dáselo a una persona o a un grupo.' },
  ],
  sitio: [
    { id: 'sitio-paredes', at: '.add-muro', round: 24, title: 'Monta tus paredes', text: 'Con una foto de cada cara, la app encuentra las presas. Tú la revisas y la publicas.' },
    { id: 'sitio-acceso', at: g('acceso'), round: 24, title: 'Reparte el código', text: 'En Acceso está el código de cada pared, con su cartel para imprimir.' },
    { id: 'sitio-personas', at: g('personas'), round: 24, title: 'Mira quién entra', text: 'En Personas ves quién ha usado el código y puedes quitarle el acceso.' },
  ],
}

export type Box = { x: number; y: number; w: number; h: number }
/** La pantalla útil: `top` y `bottom` dejan fuera la cámara y la barra del móvil */
export type View = { w: number; top: number; bottom: number }

/** Borde de la luz, hueco hasta el aviso, margen del aviso y de lo iluminado con la pantalla */
export const LIGHT = 5
const GAP = 22, EDGE = 14, CUT = 6, SIDE = 16, MAX_W = 420

/** Dónde va la luz y dónde el aviso: debajo de lo que explica, o encima si está en la mitad de abajo o no cabe. */
export function placeGuide(target: Box, noteH: number, view: View): { light: Box; noteTop: number; noteLeft: number; noteW: number; below: boolean; arrow: number } {
  const height = view.bottom - view.top
  const x = Math.max(CUT, target.x), y = Math.max(view.top + CUT, target.y)
  const w = Math.min(view.w - CUT, target.x + target.w) - x
  let h = Math.min(view.bottom - CUT - y, target.y + target.h - y, height / 2)
  const room = view.bottom - EDGE - noteH - GAP - y
  const low = y + h / 2 > view.top + height * 0.55 || h >= room
  const below = !(low && y - GAP - noteH > view.top + EDGE)
  // Debajo y sin sitio: se ilumina solo la parte de arriba
  if (below) h = Math.max(0, Math.min(h, room))
  const noteTop = Math.max(view.top + EDGE, Math.min(view.bottom - EDGE - noteH, below ? y + h + GAP : y - GAP - noteH))
  const noteW = Math.min(view.w - 2 * SIDE, MAX_W)
  const center = x + w / 2
  const noteLeft = Math.min(view.w - SIDE - noteW, Math.max(SIDE, center - noteW / 2))
  return {
    light: { x: x - LIGHT, y: y - LIGHT, w: w + 2 * LIGHT, h: h + 2 * LIGHT },
    noteTop, noteLeft, noteW, below,
    arrow: Math.min(noteLeft + noteW - 30, Math.max(noteLeft + 30, center)),
  }
}
