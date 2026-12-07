import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import { useTranslation } from 'react-i18next'
import i18n from '../i18n'
import 'leaflet/dist/leaflet.css'
import 'leaflet.markercluster'
import 'leaflet.markercluster/dist/MarkerCluster.css'
import type { Directions, Place, PlaceList, Point, SearchResult } from '../models'
import { mapListIcon } from '../listIcons'

interface Props {
  places: Place[]
  lists: PlaceList[]
  listFilter: string
  selected: Place | null
  location: Point | null
  draft: Point | null
  directions: Directions | null
  target: SearchResult | null
  picking: boolean
  onSelect: (place: Place) => void
  onPick: (point: Point) => void
  onMapPoint: (point: Point) => void
  onCenter: (point: Point) => void
}
export default function MapView(props: Props) {
  const { t } = useTranslation()
  const [tileError, setTileError] = useState(false)
  const element = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const latest = useRef(props)
  useEffect(() => { latest.current = props })

  useEffect(() => {
    if (!element.current) return
    const instance = L.map(element.current, { zoomControl: false, doubleClickZoom: false }).setView([40.4168, -3.7038], 13)
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(instance)
    tiles.on('tileerror', () => setTileError(true))
    tiles.on('tileload', () => setTileError(false))
    L.control.zoom({ position: 'bottomright', zoomInTitle: i18n.t('Acercar mapa'), zoomOutTitle: i18n.t('Alejar mapa') }).addTo(instance)
    instance.on('click', (event: L.LeafletMouseEvent) => {
      const coordinate = event.latlng.wrap()
      const point = { latitude: coordinate.lat, longitude: coordinate.lng }
      if (latest.current.picking) latest.current.onPick(point)
      else latest.current.onMapPoint(point)
    })
    instance.on('moveend', () => {
      const center = instance.getCenter().wrap()
      latest.current.onCenter({ latitude: center.lat, longitude: center.lng })
    })
    map.current = instance
    const observer = new ResizeObserver(() => instance.invalidateSize())
    observer.observe(element.current)
    return () => { observer.disconnect(); instance.remove(); map.current = null }
  }, [])
  useEffect(() => {
    const container = map.current?.getContainer()
    const attribution = map.current?.attributionControl
    const fixMap = `<a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noreferrer">${t('Corregir el mapa')}</a>`
    attribution?.addAttribution(fixMap)
    const zoomIn = container?.querySelector<HTMLAnchorElement>('.leaflet-control-zoom-in')
    const zoomOut = container?.querySelector<HTMLAnchorElement>('.leaflet-control-zoom-out')
    if (zoomIn) { zoomIn.title = t('Acercar mapa'); zoomIn.setAttribute('aria-label', t('Acercar mapa')) }
    if (zoomOut) { zoomOut.title = t('Alejar mapa'); zoomOut.setAttribute('aria-label', t('Alejar mapa')) }
    return () => { attribution?.removeAttribution(fixMap) }
  }, [t])

  useEffect(() => {
    if (!map.current) return
    const layer = L.markerClusterGroup({
      maxClusterRadius: 55,
      showCoverageOnHover: false,
      spiderfyOnMaxZoom: true,
      iconCreateFunction: cluster => {
        const count = cluster.getChildCount()
        const label = document.createElement('span')
        label.textContent = String(count)
        label.setAttribute('aria-label', t('{{count}} sitios. Acerca el mapa para verlos.', { count }))
        return L.divIcon({ className: 'map-cluster', html: label, iconSize: [46, 46] })
      },
    })
    props.places.forEach(place => {
      const active = props.selected?.id === place.id
      const color = place.status === 'WANT_TO_GO' ? 'pending' : 'visited'
      const pin = document.createElement('div')
      pin.className = `map-pin ${color} ${active ? 'active' : ''}`
      const symbol = document.createElement('span')
      symbol.textContent = mapListIcon(place.id, props.lists, props.listFilter) || (place.favorite ? '♥' : '●')
      pin.append(symbol)
      const icon = L.divIcon({
        className: '', html: pin,
        iconSize: [34, 42], iconAnchor: [17, 42],
      })
      const marker = L.marker([place.latitude, place.longitude], { icon }).addTo(layer)
      const tooltip = document.createElement('span')
      tooltip.textContent = place.name
      marker.bindTooltip(tooltip, { direction: 'top', offset: [0, -38] })
      marker.on('click', () => latest.current.picking ? latest.current.onPick({ latitude: place.latitude, longitude: place.longitude }) : latest.current.onSelect(place))
    })
    layer.addTo(map.current)
    return () => { layer.remove() }
  }, [props.places, props.selected?.id, props.lists, props.listFilter, t])

  useEffect(() => {
    if (map.current && props.selected) map.current.flyTo([props.selected.latitude, props.selected.longitude], 15, { duration: 0.6 })
  }, [props.selected])

  useEffect(() => {
    if (!map.current || !props.location) return
    const circle = L.circleMarker([props.location.latitude, props.location.longitude], {
      radius: 9, color: '#fff', weight: 3, fillColor: '#2563eb', fillOpacity: 1,
    }).addTo(map.current).bindTooltip(t('Tu ubicación'))
    map.current.flyTo([props.location.latitude, props.location.longitude], 14)
    return () => { circle.remove() }
  }, [props.location, t])

  useEffect(() => {
    if (!map.current || !props.draft) return
    const marker = L.circleMarker([props.draft.latitude, props.draft.longitude], {
      radius: 12, color: '#e88746', fillOpacity: 0.7,
    }).addTo(map.current).bindTooltip(t('Nuevo lugar'))
    map.current.flyTo([props.draft.latitude, props.draft.longitude], 16)
    return () => { marker.remove() }
  }, [props.draft, t])

  useEffect(() => {
    if (!map.current || !props.directions) return
    const line = L.polyline(props.directions.coordinates.map(([lon, lat]) => [lat, lon]), {
      color: '#185e4a', weight: 6, opacity: 0.85,
    }).addTo(map.current)
    map.current.fitBounds(line.getBounds(), { padding: [45, 45] })
    return () => { line.remove() }
  }, [props.directions])
  useEffect(() => {
    if (!map.current || !props.target) return
    const target = props.target
    const marker = L.circleMarker([target.latitude, target.longitude], { radius: 10, color: '#2563eb', fillOpacity: .6 }).addTo(map.current)
    const label = document.createElement('span'); label.textContent = target.name; marker.bindTooltip(label)
    if (target.bounds) {
      map.current.fitBounds([[target.bounds.south, target.bounds.west], [target.bounds.north, target.bounds.east]], { padding: [45, 45], maxZoom: 16 })
    } else { map.current.flyTo([target.latitude, target.longitude], 14) }
    return () => { marker.remove() }
  }, [props.target, t])

  return <><div ref={element} className={`map ${props.picking ? 'picking' : ''}`} aria-label={t('Mapa de tus lugares')} />
    {tileError && <div role="alert" className="map-error">{t('No se pudo cargar parte del mapa. Comprueba tu conexión y mueve el mapa para reintentar.')}</div>}</>
}
