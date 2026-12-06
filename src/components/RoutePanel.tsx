import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowDown, ArrowUp, LocateFixed, Navigation, Plus, Route, Trash2, X } from 'lucide-react'
import { api, errorMessage } from '../api'
import type { Directions, Place, Point, RouteMode, SavedRoute } from '../models'
import { numericLocale, translateInstruction } from '../i18n'
import MapLinks from './MapLinks'
import { googleRouteUrls } from '../mapExchange'

export default function RoutePanel({ enabled, places, routes, location, onLocate, onRefresh, onDirections }: {
  enabled: boolean
  places: Place[]; routes: SavedRoute[]; location: Point | null
  onLocate: () => void; onRefresh: () => Promise<void>
  onDirections: (directions: Directions | null) => void
}) {
  const { t } = useTranslation()
  const [editing, setEditing] = useState<Partial<SavedRoute> | null>(null)
  const [stops, setStops] = useState<number[]>([])
  const [mode, setMode] = useState<RouteMode>('DRIVING')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [active, setActive] = useState<{ route: SavedRoute; directions: Directions } | null>(null)
  const [useLocation, setUseLocation] = useState(false)
  const [deleting, setDeleting] = useState<number | null>(null)
  const placeName = (id: number) => places.find(place => place.id === id)?.name ?? t('Lugar no disponible')
  function edit(route: Partial<SavedRoute>) {
    setEditing(route); setStops(route.stopIds ?? []); setMode(route.mode ?? 'DRIVING'); setError(''); setActive(null); onDirections(null)
  }
  function move(index: number, delta: number) {
    const next = [...stops]; [next[index], next[index + delta]] = [next[index + delta], next[index]]; setStops(next)
  }
  return <section className="routes-panel">
    <div className="section-title"><div><span className="eyebrow">{t('EL CAMINO TAMBIÉN CUENTA')}</span><h2>{t('Mis rutas')}</h2></div><button className="small-button" onClick={() => edit({})}><Plus size={16} /> {t('Nueva')}</button></div>
    <p className="muted">{t('Une tus lugares en el orden que tú elijas. Sin prisas, sin perderte.')}</p>
    <div className="route-mode"><Navigation size={16} /><span>{t('En coche o a pie · OSRM')}</span></div>
    <label className="checkbox route-location"><input type="checkbox" checked={useLocation} onChange={event => { setUseLocation(event.target.checked); if (event.target.checked && !location) onLocate() }} /> {t('Empezar desde mi ubicación')}</label>
    {useLocation && !location && <button className="text-button" onClick={onLocate}><LocateFixed size={15} /> {t('Obtener ubicación')}</button>}
    {error && <div role="alert" className="form-error">{t(error)}</div>}
    {editing && <form className="route-editor" onSubmit={async event => {
      event.preventDefault()
      if (!enabled) { setError('Reinicia el backend para activar estas mejoras. Tus datos se conservan.'); return }
      setBusy(true); setError('')
      const data = new FormData(event.currentTarget)
      try {
        await api(`/routes${editing.id ? `/${editing.id}` : ''}`, editing.id ? 'PUT' : 'POST', { name: String(data.get('name')), stopIds: stops, mode })
        await onRefresh(); setEditing(null)
      } catch (error) { setError(errorMessage(error)) } finally { setBusy(false) }
    }}>
      <div className="section-title"><h3>{t(editing.id ? 'Editar ruta' : 'Una nueva aventura')}</h3><button type="button" className="icon-button" aria-label={t('Cancelar ruta')} onClick={() => setEditing(null)}><X size={18} /></button></div>
      <label>{t('Nombre')}<input name="name" required maxLength={120} defaultValue={editing.name} placeholder={t('Un sábado por Madrid…')} /></label>
      <label>{t('Desplazamiento')}<select value={mode} onChange={event => setMode(event.target.value as RouteMode)}><option value="DRIVING">{t('En coche')}</option><option value="WALKING">{t('A pie')}</option></select></label>
      <div className="route-stops">{stops.map((id, index) => <div className="route-stop" key={`${id}-${index}`}><span className="stop-number">{index + 1}</span><span>{placeName(id)}</span><button type="button" className="icon-button" disabled={index === 0} aria-label={t('Subir parada')} onClick={() => move(index, -1)}><ArrowUp size={14} /></button><button type="button" className="icon-button" disabled={index === stops.length - 1} aria-label={t('Bajar parada')} onClick={() => move(index, 1)}><ArrowDown size={14} /></button><button type="button" className="icon-button" aria-label={t('Quitar parada')} onClick={() => setStops(stops.filter((_, i) => i !== index))}><X size={14} /></button></div>)}</div>
      <label>{t('Añadir parada')}<select value="" disabled={stops.length >= 12} onChange={event => setStops([...stops, Number(event.target.value)])}><option value="">{t('Elige uno de tus lugares')}</option>{places.filter(place => place.id !== stops.at(-1)).map(place => <option value={place.id} key={place.id}>{place.name}</option>)}</select></label>
      <p className="muted small">{t('De 2 a 12 paradas. La ruta respeta este orden.')}</p>
      <button className="primary" disabled={!enabled || busy || stops.length < 2}>{t(busy ? 'Guardando…' : 'Guardar ruta')}</button>
    </form>}
    {active && <div className="directions-card">
      <div className="section-title"><h3>{active.route.name}</h3><button className="icon-button" aria-label={t('Cerrar indicaciones')} onClick={() => { setActive(null); onDirections(null) }}><X size={17} /></button></div>
      <div className="route-metrics"><strong>{(active.directions.distance / 1000).toLocaleString(numericLocale(), { maximumFractionDigits: 1 })} <small>km</small></strong><strong>{Math.ceil(active.directions.duration / 60)} <small>min</small></strong></div>
      <p className="muted small">{t(active.route.mode === 'WALKING' ? 'A pie' : 'En coche')}</p>
      {active.route.mode === 'WALKING' && <p className="muted small"><a href="https://routing.openstreetmap.de/about.html" target="_blank" rel="noreferrer">OSRM · FOSSGIS</a> · <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noreferrer">{t('Corregir el mapa')}</a></p>}
      <p className="muted small">{t('Tiempo estimado, sin tráfico en tiempo real. Respeta siempre las señales.')}</p>
      <ol className="directions-list">{active.directions.steps.map((step, index) => <li key={index}><span>{translateInstruction(step.instruction)}</span><small>{Math.round(step.distance)} m</small></li>)}</ol>
    </div>}
    {!routes.length && !editing && <div className="empty-mini"><Route /><h3>{t('Un camino a tu medida')}</h3><p>{t('Guarda al menos dos lugares y diseña tu primera ruta.')}</p><button className="secondary" onClick={() => edit({})}>{t('Crear una ruta')}</button></div>}
    {routes.map(route => <article className="saved-route" key={route.id}><div className="section-title"><h3>{route.name}</h3><button className="icon-button danger" aria-label={t('Eliminar {{name}}', { name: route.name })} onClick={() => setDeleting(route.id)}><Trash2 size={16} /></button></div>
      <p className="tag">{t(route.completed ? 'Ruta finalizada' : 'Ruta pendiente')}</p>
      <details className="exchange-help"><summary>{t('Finalización y notas')}</summary><form key={`${route.id}-${route.completed}-${route.notes}`} onSubmit={async event => {
        event.preventDefault(); const data = new FormData(event.currentTarget); setBusy(true); setError('')
        try { await api(`/routes/${route.id}/progress`, 'PUT', { completed: data.get('completed') === 'on', notes: String(data.get('notes')) }); await onRefresh() }
        catch (error) { setError(errorMessage(error)) } finally { setBusy(false) }
      }}><label className="checkbox"><input name="completed" type="checkbox" defaultChecked={route.completed} />{t('Marcar como finalizada')}</label><label>{t('Notas de la ruta')}<textarea name="notes" rows={3} maxLength={4000} defaultValue={route.notes} /></label><button className="secondary" disabled={busy}>{t('Guardar')}</button></form></details>
      <p className="muted small">{t('{{count}} paradas', { count: route.stopIds.length })} · {t(route.mode === 'WALKING' ? 'A pie' : 'En coche')}</p><div className="route-preview">{route.stopIds.map((id, index) => <span key={index}><i />{placeName(id)}</span>)}</div>
      <details className="exchange-help"><summary>{t('Enviar o abrir esta ruta')}</summary>{route.stopIds.every(id => places.some(place => place.id === id))
        ? <MapLinks name={route.name} urls={googleRouteUrls([...(useLocation && location ? [location] : []), ...route.stopIds.map(id => {
          const place = places.find(place => place.id === id)
          if (!place) throw new Error('La ruta contiene paradas no válidas')
          return place
        })], route.mode)} />
        : <p className="form-error" role="alert">{t('La ruta contiene paradas no válidas')}</p>}</details>
      {deleting === route.id ? <div className="inline-confirm">{t('¿Eliminar ruta?')}<button className="text-button danger" disabled={busy} onClick={async () => {
        setBusy(true); setError('')
        try { await api(`/routes/${route.id}`, 'DELETE'); await onRefresh(); setDeleting(null); if (active?.route.id === route.id) { setActive(null); onDirections(null) } }
        catch (error) { setError(errorMessage(error)) } finally { setBusy(false) }
      }}>{t('Eliminar')}</button><button className="text-button" onClick={() => setDeleting(null)}>{t('Cancelar')}</button></div> : <div className="form-actions"><button className="secondary" onClick={() => edit(route)}>{t('Editar')}</button><button className="primary" disabled={busy || (useLocation && !location)} onClick={async () => {
        setBusy(true); setError('')
        try {
          const directions = await api<Directions>(`/routes/${route.id}/directions`, 'POST', useLocation ? location : undefined)
          setActive({ route, directions }); onDirections(directions); setEditing(null)
        } catch (error) { setError(errorMessage(error)) } finally { setBusy(false) }
      }}><Navigation size={15} />{t(busy ? 'Calculando…' : 'Ver ruta')}</button></div>}
    </article>)}
  </section>
}
