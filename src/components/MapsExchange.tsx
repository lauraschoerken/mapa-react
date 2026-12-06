import { useState } from 'react'
import { Download, Search, Upload } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { api, errorMessage } from '../api'
import { categories, categoryValue, isCategory } from '../models'
import type { CustomCategory, Place, Point, SavedRoute, SearchResult } from '../models'
import { bundle, parseGoogleLink, parseMapFile, serializeMap } from '../mapExchange'
import type { ImportDraft } from '../mapExchange'

export default function MapsExchange({ places, routes, onRefresh, initialLink, near }: {
  places: Place[]; routes: SavedRoute[]; onRefresh: () => Promise<void>; initialLink: string; near: Point | null
}) {
  const { t } = useTranslation()
  const [url, setUrl] = useState(initialLink)
  const [draft, setDraft] = useState<ImportDraft | null>(null)
  const [selected, setSelected] = useState<boolean[]>([])
  const [choices, setChoices] = useState<{ index: number; items: SearchResult[] } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [scope, setScope] = useState('ALL')
  const [category, setCategory] = useState('')
  const [routeId, setRouteId] = useState('')
  const [format, setFormat] = useState<'json' | 'geojson' | 'kml'>('json')
  const [includeNotes, setIncludeNotes] = useState(false)
  const [listName, setListName] = useState('')
  const customs: CustomCategory[] = [...new Map(places.flatMap(place => place.customCategoryId == null || place.customCategoryName == null
    ? [] : [[place.customCategoryId, { id: place.customCategoryId, name: place.customCategoryName }] as const])).values()]
  const duplicate = (item: ImportDraft['places'][number]) => item.resolved && places.some(place => place.name.trim().toLocaleLowerCase() === item.place.name.trim().toLocaleLowerCase()
    && Math.abs(place.latitude - item.place.latitude) < .000001 && Math.abs(place.longitude - item.place.longitude) < .000001)
  function preview(value: ImportDraft) { setDraft(value); setSelected(value.places.map(item => !duplicate(item))); setChoices(null); setSuccess('') }
  async function run(action: () => Promise<void>) {
    setBusy(true); setError('')
    try { await action() } catch (error) { setError(errorMessage(error)) } finally { setBusy(false) }
  }
  const pickedRoute = routes.find(route => String(route.id) === routeId)
  const exportedPlaces = places.filter(place => pickedRoute ? pickedRoute.stopIds.includes(place.id)
    : (!category || categoryValue(place) === category) && (scope === 'ALL' || (scope === 'FAVORITE' ? place.favorite : scope === 'RECURRENT' ? place.recurrent : place.status === scope)))
  const exportedRoutes = pickedRoute ? [pickedRoute] : routes.filter(route => route.stopIds.every(id => exportedPlaces.some(place => place.id === id)))
  const ready = draft !== null && selected.some(Boolean) && draft.places.every((item, index) => !selected[index] || item.resolved)
  const includedRoutes = draft?.routes.filter(route => route.stopIndexes.every(index => selected[index])) ?? []
  return <section className="maps-exchange">
    <h3>{t('Google Maps y archivos')}</h3>
    <p className="muted">{t('Intercambia sitios y paradas de rutas. No es una sincronización de tu cuenta de Google.')}</p>
    <details className="exchange-help"><summary>{t('Cómo traer favoritos y listas de Google')}</summary><p className="muted small">{t('Descarga tus datos desde Google Takeout (Guardado y Maps: tus sitios), descomprime el ZIP y selecciona un CSV o GeoJSON. My Maps permite exportar KML. No subas contraseñas ni el ZIP completo.')}</p>
      <p className="muted small">{t('Los CSV de listas pueden no tener coordenadas: confirma cada sitio con la búsqueda. Los enlaces de listas completas y los identificadores sin nombre no se pueden importar directamente.')}</p>
      <a href="https://takeout.google.com/" target="_blank" rel="noreferrer">Google Takeout</a> · <a href="https://mymaps.google.com/" target="_blank" rel="noreferrer">Google My Maps</a>
    </details>
    <form onSubmit={event => {
      event.preventDefault()
      void run(async () => { const expanded = await api<{ url: string }>('/map-links/expand', 'POST', { url }); preview(parseGoogleLink(expanded.url)); setListName('') })
    }}><label>{t('Enlace de Google Maps')}<input type="url" required value={url} maxLength={4096} onChange={event => setUrl(event.target.value)} placeholder="https://maps.app.goo.gl/…" /></label><button className="primary" disabled={busy}><Upload size={16} />{t('Revisar enlace')}</button></form>
    <label className="file-input">{t('Importar un archivo (JSON, GeoJSON, CSV o KML)')}<input type="file" accept=".json,.geojson,.csv,.kml" disabled={busy} onChange={event => {
      const file = event.target.files?.[0]; event.target.value = ''
      if (!file) return
      void run(async () => {
        if (file.size > 5 * 1024 * 1024) throw new Error('El archivo supera 5 MB. Divide la exportación.')
        preview(parseMapFile(await file.text(), file.name))
        setListName(file.name.replace(/\.[^.]+$/, '').slice(0, 120))
      })
    }} /></label>
    {success && <p className="success-message" role="status">{success}</p>}
    {error && <div className="form-error" role="alert">{t(error)}</div>}
    {draft && <section className="import-preview">
      <h3>{t('Revisar antes de importar')}</h3><p className="muted small">{t('Se crearán copias nuevas. No se modifican tus sitios, y los duplicados detectados empiezan desmarcados.')}</p>
      <label>{t('Crear o añadir a una lista (opcional)')}<input value={listName} maxLength={120} onChange={event => setListName(event.target.value)} /></label>
      {draft.warnings.map(warning => <p className="upgrade-notice" key={warning}>{t(warning)}</p>)}
      {draft.places.map((item, index) => <article className="import-place" key={index}>
        <label className="checkbox"><input type="checkbox" disabled={busy} checked={selected[index] ?? false} onChange={event => setSelected(current => current.map((value, i) => i === index ? event.target.checked : value))} />{item.place.name}</label>
        {duplicate(item) && <p className="muted small">{t('Ya tienes un sitio con este nombre y coordenadas.')}</p>}
        {item.resolved ? <p className="muted small">{item.place.address || `${item.place.latitude.toFixed(5)}, ${item.place.longitude.toFixed(5)}`}</p> : <>
          <p className="muted small">{t('Ubicación pendiente de confirmar')}</p>
          <form onSubmit={event => {
            event.preventDefault(); const data = new FormData(event.currentTarget)
            void run(async () => { setChoices({ index, items: await api<SearchResult[]>(`/search?q=${encodeURIComponent(String(data.get('query')))}${near ? `&latitude=${near.latitude}&longitude=${near.longitude}` : ''}`) }) })
          }}><label>{t('Buscar ubicación de {{name}}', { name: item.place.name })}<input name="query" required minLength={3} maxLength={200} defaultValue={item.query} /></label><button className="secondary" disabled={busy}><Search size={15} />{t('Buscar ubicación')}</button></form>
        </>}
        {choices?.index === index && <>
          {!choices.items.length && <p className="muted small">{t('No hemos encontrado resultados. Prueba con la ciudad o añade el punto manualmente.')}</p>}
          {choices.items.map((result, resultIndex) => <button className="search-result" disabled={busy} key={resultIndex} onClick={() => {
            setDraft(current => current ? { ...current, places: current.places.map((existing, i) => i === index ? {
              ...existing, resolved: true, place: { ...existing.place, latitude: result.latitude, longitude: result.longitude,
                address: result.address, addressParts: result.addressParts, category: existing.place.category === 'OTHER' ? result.category : existing.place.category },
            } : existing) } : null); setChoices(null)
          }}><span><strong>{result.name}</strong><small>{result.address}</small><small>{t(categories[result.category])}</small></span></button>)}
        </>}
        <details><summary>{t('Editar datos o coordenadas')}</summary>
          <form onSubmit={event => {
            event.preventDefault(); const data = new FormData(event.currentTarget)
            const latitude = Number(data.get('latitude')), longitude = Number(data.get('longitude'))
            if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) { setError('Coordenadas no válidas'); return }
            setDraft(current => current ? { ...current, places: current.places.map((existing, i) => i === index ? { ...existing, resolved: true, place: {
              ...existing.place, name: String(data.get('name')), latitude, longitude,
            } } : existing) } : null)
          }}><label>{t('Nombre')}<input name="name" required maxLength={120} defaultValue={item.place.name} /></label><div className="form-row"><label>{t('Latitud')}<input name="latitude" required type="number" min="-90" max="90" step="any" defaultValue={item.resolved ? item.place.latitude : ''} /></label><label>{t('Longitud')}<input name="longitude" required type="number" min="-180" max="180" step="any" defaultValue={item.resolved ? item.place.longitude : ''} /></label></div><button className="secondary" disabled={busy}>{t('Confirmar datos')}</button></form>
        </details>
        <label>{t('Categoría')}<select disabled={busy} value={item.place.category === 'CUSTOM' ? `CUSTOM:${item.customCategoryName}` : item.place.category} onChange={event => {
          const value = event.target.value, custom = value.startsWith('CUSTOM:') ? value.slice(7) : null
          setDraft(current => current ? { ...current, places: current.places.map((existing, i) => i === index ? { ...existing,
            customCategoryName: custom, place: { ...existing.place, category: isCategory(value) ? value : 'CUSTOM' },
          } : existing) } : null)
        }}>{Object.entries(categories).filter(([key]) => key !== 'CUSTOM').map(([key, label]) => <option key={key} value={key}>{t(label)}</option>)}{item.customCategoryName && <option value={`CUSTOM:${item.customCategoryName}`}>{item.customCategoryName}</option>}{customs.filter(category => category.name !== item.customCategoryName).map(category => <option key={category.id} value={`CUSTOM:${category.name}`}>{category.name}</option>)}</select></label>
        <label>{t('En mi mapa')}<select disabled={busy} value={item.place.status} onChange={event => {
          const status = event.target.value === 'VISITED' ? 'VISITED' : 'WANT_TO_GO'
          setDraft(current => current ? { ...current, places: current.places.map((existing, i) => i === index ? { ...existing, place: { ...existing.place, status } } : existing) } : null)
        }}><option value="WANT_TO_GO">{t('Quiero ir')}</option><option value="VISITED">{t('Ya he ido')}</option></select></label>
        <div className="check-row">{(['favorite', 'recurrent'] as const).map(field => <label key={field}><input type="checkbox" disabled={busy} checked={item.place[field]} onChange={event => setDraft(current => current ? { ...current, places: current.places.map((existing, i) => i === index ? { ...existing, place: { ...existing.place, [field]: event.target.checked } } : existing) } : null)} />{t(field === 'favorite' ? 'Favorito' : 'Recurrente')}</label>)}</div>
      </article>)}
      {draft.routes.map((route, index) => <div className="form-section" key={index}><label>{t('Nombre de la ruta')}<input value={route.name} required maxLength={120} disabled={busy} onChange={event => setDraft(current => current ? { ...current, routes: current.routes.map((existing, i) => i === index ? { ...existing, name: event.target.value } : existing) } : null)} /></label><label>{t('Desplazamiento')}<select value={route.mode} disabled={busy} onChange={event => setDraft(current => current ? { ...current, routes: current.routes.map((existing, i) => i === index ? { ...existing, mode: event.target.value === 'WALKING' ? 'WALKING' : 'DRIVING' } : existing) } : null)}><option value="DRIVING">{t('En coche')}</option><option value="WALKING">{t('A pie')}</option></select></label>
        <ol>{route.stopIndexes.map((stop, i) => <li key={i}>{draft.places[stop].place.name}</li>)}</ol>
      </div>)}
      <p className="muted small">{t('Rutas incluidas: {{included}} de {{total}}. Solo se incluyen rutas con todas sus paradas seleccionadas.', { included: includedRoutes.length, total: draft.routes.length })}</p>
      <div className="form-actions"><button className="secondary" disabled={busy} onClick={() => { setDraft(null); setChoices(null) }}>{t('Cancelar')}</button><button className="primary" disabled={busy || !ready} onClick={() => void run(async () => {
        const indexes = draft.places.map((_, index) => index).filter(index => selected[index])
        const result = await api<{ places: number; routes: number }>('/import', 'POST', {
          places: indexes.map(index => ({ place: draft.places[index].place, customCategoryName: draft.places[index].customCategoryName })),
          routes: includedRoutes.map(route => ({ ...route, stopIndexes: route.stopIndexes.map(index => indexes.indexOf(index)) })),
          listName: listName.trim() || null,
        })
        setDraft(null); setChoices(null); setSuccess(t('Importación completada · Sitios: {{places}} · Rutas: {{routes}}', result)); await onRefresh()
      })}><Upload size={16} />{t(busy ? 'Guardando…' : 'Importar seleccionados')}</button></div>
    </section>}
    <section className="form-section">
      <h3>{t('Exportar sitios y rutas')}</h3>
      <label>{t('Qué sitios exportar')}<select value={scope} onChange={event => { setScope(event.target.value); setRouteId('') }}><option value="ALL">{t('Todos')}</option><option value="FAVORITE">{t('Favoritos')}</option><option value="VISITED">{t('He ido')}</option><option value="WANT_TO_GO">{t('Quiero ir')}</option><option value="RECURRENT">{t('Recurrentes')}</option></select></label>
      <label>{t('Categoría')}<select value={category} onChange={event => { setCategory(event.target.value); setRouteId('') }}><option value="">{t('Todas las categorías')}</option>{Object.entries(categories).filter(([key]) => key !== 'CUSTOM').map(([key, label]) => <option key={key} value={key}>{t(label)}</option>)}{customs.map(item => <option key={item.id} value={`CUSTOM:${item.id}`}>{item.name}</option>)}</select></label>
      <label>{t('O exportar una ruta concreta')}<select value={routeId} onChange={event => setRouteId(event.target.value)}><option value="">{t('Usar los filtros de sitios')}</option>{routes.map(route => <option key={route.id} value={route.id}>{route.name}</option>)}</select></label>
      <label>{t('Formato')}<select value={format} onChange={event => { const value = event.target.value; if (value === 'json' || value === 'geojson' || value === 'kml') setFormat(value) }}><option value="json">Entre Sitios · JSON</option><option value="geojson">GeoJSON</option><option value="kml">Google My Maps · KML</option></select></label>
      <label className="checkbox"><input type="checkbox" checked={includeNotes} onChange={event => setIncludeNotes(event.target.checked)} />{t('Incluir mis notas privadas de los sitios')}</label>
      <p className="muted small">{t('Se exportan categorías, favoritos, recurrentes, estados y paradas. Nunca usuarios, invitaciones ni diarios de valoraciones. KML muestra estos datos en My Maps, no los convierte en favoritos nativos de Google.')}</p>
      <p className="muted small">{t('Rutas incluidas: {{included}} de {{total}}. Solo se incluyen rutas con todas sus paradas seleccionadas.', { included: exportedRoutes.length, total: pickedRoute ? 1 : routes.length })}</p>
      <button className="primary" disabled={!exportedPlaces.length || busy} onClick={() => void run(async () => {
        const content = serializeMap(bundle(exportedPlaces, exportedRoutes, includeNotes), format)
        const file = new Blob([content], { type: format === 'kml' ? 'application/vnd.google-earth.kml+xml' : 'application/json' })
        if (file.size > 5 * 1024 * 1024) throw new Error('El archivo supera 5 MB. Divide la exportación.')
        const link = document.createElement('a'), href = URL.createObjectURL(file)
        link.href = href; link.download = `entre-sitios.${format}`; link.click(); setTimeout(() => URL.revokeObjectURL(href), 1000)
      })}><Download size={16} />{t('Descargar archivo')}</button>
    </section>
  </section>
}
