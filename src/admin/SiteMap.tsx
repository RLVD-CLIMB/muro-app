import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useEffect, useRef, useState } from 'react'

export type Point = { lat: number; lng: number }
export type Marker = Point & { label: string; onTap?: () => void; selected?: boolean; locked?: boolean }

/** Sin puntos, la península entera */
const SPAIN: L.LatLngTuple = [40.2, -3.7]

/** Marcador dibujado con CSS: los iconos por defecto de Leaflet no sobreviven al empaquetado */
const icon = (className = 'map-pin') => L.divIcon({ className, iconSize: [26, 26], iconAnchor: [13, 13] })

/** El motivo, con lo que puede hacer quien lo lee. Los códigos son los de la API de ubicación */
const WHY: Record<number, string> = {
  1: 'El móvil no deja ver tu ubicación. Actívala en Ajustes › Privacidad › Localización para el navegador o la app, y vuelve a tocar.',
  2: 'El móvil no sabe dónde estás ahora. Prueba al aire libre o con el wifi encendido.',
  3: 'La ubicación tarda demasiado. Vuelve a tocar.',
}

/** Mapa de OpenStreetMap: enseña marcadores o, con `onPick`, deja colocar uno (tocando o arrastrando). Con `locate`, un botón lo centra en ti */
export default function SiteMap({ markers = [], picked, onPick, locate, inset, focus, onLocate, autoLocate }: { markers?: Marker[]; picked?: Point | null; onPick?: (p: Point) => void; locate?: boolean; inset?: { top: number; bottom: number }; focus?: Point | null; onLocate?: (p: Point) => void; autoLocate?: boolean }) {
  const me = useRef<L.Marker | null>(null)
  const [error, setError] = useState<string | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const layer = useRef<L.LayerGroup | null>(null)
  const pick = useRef(onPick)
  const fitted = useRef('')
  useEffect(() => { pick.current = onPick }, [onPick])

  useEffect(() => {
    const m = L.map(box.current!).setView(SPAIN, 5)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m)
    m.on('click', (e) => pick.current?.(e.latlng))
    layer.current = L.layerGroup().addTo(m)
    map.current = m
    // Si el contenedor cambia de tamaño (pantalla completa, teclado), el mapa se recalcula
    const watch = new ResizeObserver(() => m.invalidateSize())
    watch.observe(box.current!)
    return () => { watch.disconnect(); m.remove(); map.current = null; fitted.current = '' }
  }, [])

  const key = JSON.stringify([markers.map((m) => [m.lat, m.lng, m.label, m.selected]), picked])
  useEffect(() => {
    const m = map.current
    if (!m || !layer.current) return
    layer.current.clearLayers()
    for (const x of markers) {
      const marker = L.marker([x.lat, x.lng], { icon: icon(['map-pin', x.selected ? 'sel' : '', x.locked ? 'locked' : ''].filter(Boolean).join(' ')), title: x.label, alt: x.label }).addTo(layer.current)
      if (x.onTap) marker.on('click', x.onTap)
    }
    if (picked) {
      const marker = L.marker([picked.lat, picked.lng], { icon: icon(), draggable: Boolean(pick.current), title: 'Ubicación', alt: 'Ubicación' }).addTo(layer.current)
      marker.on('dragend', () => pick.current?.(marker.getLatLng()))
      m.setView([picked.lat, picked.lng], Math.max(m.getZoom(), 16))
    } else if (markers.length) {
      // Cambiar solo cuál está elegido no vuelve a encuadrar
      const at = JSON.stringify(markers.map((x) => [x.lat, x.lng]))
      if (fitted.current === at) return
      fitted.current = at
      m.fitBounds(L.latLngBounds(markers.map((x) => [x.lat, x.lng])), { paddingTopLeft: [30, inset?.top ?? 30], paddingBottomRight: [30, inset?.bottom ?? 30], maxZoom: 15 })
    }
    // `key` resume marcadores y punto elegido
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  function center(zoom = 15, quiet = false) {
    setError(null)
    if (!navigator.geolocation) return quiet ? undefined : setError('Este dispositivo no da la ubicación')
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const m = map.current
        if (!m) return
        const here: L.LatLngTuple = [coords.latitude, coords.longitude]
        me.current?.remove()
        me.current = L.marker(here, { icon: icon('map-me'), title: 'Estás aquí', alt: 'Estás aquí' }).addTo(m)
        m.setView(here, zoom)
        onLocate?.({ lat: coords.latitude, lng: coords.longitude })
      },
      (e) => { if (!quiet) setError(WHY[e.code] ?? 'No se pudo obtener tu ubicación') }, { enableHighAccuracy: true, timeout: 15000 })
  }

  // `autoLocate`: al entrar se centra en ti, a un nivel donde se vean los sitios cercanos
  const first = useRef(true)
  useEffect(() => {
    if (!first.current) return
    first.current = false
    if (autoLocate) setTimeout(() => center(13, true))
    // solo al montar
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => { if (focus) map.current?.panTo([focus.lat, focus.lng]) }, [focus])

  return (
    <>
      <div ref={box} className="map" />
      {locate && <button type="button" className="secondary locate" onClick={() => center()} aria-label="Centrar en mi ubicación" title="Centrar en mi ubicación">◎</button>}
      {error && <p role="alert" className="error">{error}</p>}
    </>
  )
}
