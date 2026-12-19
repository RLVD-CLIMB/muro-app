export type Position = { lat: number; lng: number }

const DENIED = 'No hay permiso de ubicación para esta web. En iPhone: Ajustes › Privacidad y seguridad › Localización › Sitios web de Safari › «Al usar la app».'
const FAILED = 'No se pudo saber dónde estás. Comprueba que la localización está activada y vuelve a probar.'

/** La posición del dispositivo; si falla, el mensaje dice qué hacer */
export const locate = () => new Promise<Position>((resolve, reject) => {
  if (!navigator.geolocation) return reject(new Error('Este dispositivo no da la ubicación'))
  navigator.geolocation.getCurrentPosition(
    (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
    (e) => reject(new Error(e?.code === 1 ? DENIED : FAILED)),
    { timeout: 15_000, maximumAge: 60_000 },
  )
})

/** Distancia en línea recta, en km (haversine) */
export function distanceKm(a: Position, b: Position): number {
  const rad = (d: number) => (d * Math.PI) / 180
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(h))
}
