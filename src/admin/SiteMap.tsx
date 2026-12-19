import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useEffect, useRef } from 'react'

export type Point = { lat: number; lng: number }
export type Marker = Point & { label: string; onTap?: () => void }

/** Sin puntos, la península entera */
const SPAIN: L.LatLngTuple = [40.2, -3.7]

/** Marcador dibujado con CSS: los iconos por defecto de Leaflet no sobreviven al empaquetado */
const icon = () => L.divIcon({ className: 'map-pin', iconSize: [26, 26], iconAnchor: [13, 26] })

/** Mapa de OpenStreetMap: enseña marcadores o, con `onPick`, deja colocar uno (tocando o arrastrando) */
export default function SiteMap({ markers = [], picked, onPick }: { markers?: Marker[]; picked?: Point | null; onPick?: (p: Point) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const layer = useRef<L.LayerGroup | null>(null)
  const pick = useRef(onPick)
  useEffect(() => { pick.current = onPick }, [onPick])

  useEffect(() => {
    const m = L.map(box.current!).setView(SPAIN, 5)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m)
    m.on('click', (e) => pick.current?.(e.latlng))
    layer.current = L.layerGroup().addTo(m)
    map.current = m
    return () => { m.remove(); map.current = null }
  }, [])

  const key = JSON.stringify([markers.map((m) => [m.lat, m.lng, m.label]), picked])
  useEffect(() => {
    const m = map.current
    if (!m || !layer.current) return
    layer.current.clearLayers()
    for (const x of markers) {
      const marker = L.marker([x.lat, x.lng], { icon: icon(), title: x.label, alt: x.label }).addTo(layer.current)
      if (x.onTap) marker.on('click', x.onTap)
    }
    if (picked) {
      const marker = L.marker([picked.lat, picked.lng], { icon: icon(), draggable: Boolean(pick.current), title: 'Ubicación', alt: 'Ubicación' }).addTo(layer.current)
      marker.on('dragend', () => pick.current?.(marker.getLatLng()))
      m.setView([picked.lat, picked.lng], Math.max(m.getZoom(), 16))
    } else if (markers.length) {
      m.fitBounds(L.latLngBounds(markers.map((x) => [x.lat, x.lng])), { padding: [30, 30], maxZoom: 15 })
    }
    // `key` resume marcadores y punto elegido
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  return <div ref={box} className="map" />
}
