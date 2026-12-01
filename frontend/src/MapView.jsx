import { useEffect, useRef } from 'react'
import L from 'leaflet'

const dot = (color) =>
  L.divIcon({ className: '', html: `<div class="pin" style="background:${color}"></div>`, iconSize: [18, 18], iconAnchor: [9, 9] })

export default function MapView({ destinations, selected, onSelect }) {
  const el = useRef(null)
  const map = useRef(null)
  const layer = useRef(null)
  const pick = useRef(onSelect)
  useEffect(() => {
    pick.current = onSelect
  }, [onSelect])

  useEffect(() => {
    map.current = L.map(el.current, { scrollWheelZoom: false }).setView([20, 10], 2)
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map.current)
    layer.current = L.layerGroup().addTo(map.current)
    return () => map.current.remove()
  }, [])

  useEffect(() => {
    layer.current.clearLayers()
    destinations.forEach((d, i) => {
      const isSel = d.name === selected
      L.marker([d.lat, d.lng], { icon: dot(isSel ? '#e8590c' : i === 0 ? '#0f9d8a' : '#64748b') })
        .bindTooltip(`${d.name} · ${d.blendScore}`)
        .on('click', () => pick.current(d.name))
        .addTo(layer.current)
    })
    const pts = destinations.map((d) => [d.lat, d.lng])
    if (pts.length) map.current.fitBounds(pts, { padding: [40, 40], maxZoom: 5 })
  }, [destinations, selected])

  return <div ref={el} className="map" />
}
