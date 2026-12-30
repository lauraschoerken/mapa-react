import { useCallback, useEffect, useRef, useState } from 'react'
import { thumbnail } from './thumbnail'
import { useTranslation } from 'react-i18next'
import { ArrowDownUp, ArrowRight, Check, Compass, Heart, Layers, List, LocateFixed, LogOut, MapPin, Menu, Plus, Repeat2, Route, Search, Settings, Share2, X } from 'lucide-react'
import AuthScreen from './components/AuthScreen'
import MapView from './components/MapView'
import PlaceForm from './components/PlaceForm'
import PlaceDetail from './components/PlaceDetail'
import RoutePanel from './components/RoutePanel'
import Preferences from './components/Preferences'
import CategorySettings from './components/CategorySettings'
import SharingPanel from './components/SharingPanel'
import MapSearch from './components/MapSearch'
import ListsPanel, { PublicList } from './components/ListsPanel'
import PresenceDetection from './components/PresenceDetection'
import AdminBackup from './components/AdminBackup'
import AdminUsers from './components/AdminUsers'
import AccountPanel from './components/AccountPanel'
import { numericLocale } from './i18n'
import { api, ApiError, errorMessage, refreshCsrf } from './api'
import { categories, categoryValue, emptyAddress, ratingDimensions } from './models'
import type { Checkin, CustomCategory, Directions, Inbox, Place, PlaceInput, PlaceList, Point, PresenceMode, RatingDimension, SavedRoute, SearchResult, User } from './models'

const emptyInbox: Inbox = { lists: [], groups: [] }
function loadInbox() { return api<Inbox>('/invitations').catch(() => emptyInbox) }

type CategoryLoad = { available: true; items: CustomCategory[] } | { available: false; message: string }
async function loadCategories(): Promise<CategoryLoad> {
  try { return { available: true, items: await api<CustomCategory[]>('/categories') } }
  catch (error) {
    if (error instanceof ApiError && error.status === 404) return { available: false, message: 'Reinicia el backend para activar estas mejoras. Tus datos se conservan.' }
    throw error
  }
}
const searchable = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().trim()

type Filter = 'ALL' | 'WANT_TO_GO' | 'VISITED' | 'FAVORITE' | 'RECURRENT'
const filters: { value: Filter; label: string }[] = [
  { value: 'ALL', label: 'Todos' }, { value: 'WANT_TO_GO', label: 'Quiero ir' },
  { value: 'VISITED', label: 'He ido' }, { value: 'FAVORITE', label: 'Favoritos' },
  { value: 'RECURRENT', label: 'Recurrentes' },
]

export default function App() {
  const { t, i18n } = useTranslation()
  const [user, setUser] = useState<User | null>(null)
  const sessionEpoch = useRef(0)
  const [booting, setBooting] = useState(true)
  const [error, setError] = useState('')
  const [places, setPlaces] = useState<Place[]>([])
  const [routes, setRoutes] = useState<SavedRoute[]>([])
  const [customCategories, setCustomCategories] = useState<CustomCategory[]>([])
  const [featuresReady, setFeaturesReady] = useState(false)
  const [loading, setLoading] = useState(false)
  const [tab, setTab] = useState<'places' | 'routes' | 'settings' | 'sharing' | 'lists'>('places')
  const [lists, setLists] = useState<PlaceList[]>([])
  const [inbox, setInbox] = useState<Inbox>(emptyInbox)
  const [listToOpen, setListToOpen] = useState<number | null>(null)
  const [listFilter, setListFilter] = useState('')
  const [checkins, setCheckins] = useState<Checkin[]>([])
  const [presenceMode, setPresenceMode] = useState<PresenceMode>('OFF')
  const [tracking, setTracking] = useState(false)
  const [searchCenter, setSearchCenter] = useState<Point | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const publicToken = new URLSearchParams(window.location.search).get('list')
  const [filter, setFilter] = useState<Filter>('ALL')
  const [category, setCategory] = useState('')
  const [query, setQuery] = useState('')
  const [cityQuery, setCityQuery] = useState('')
  const [postalQuery, setPostalQuery] = useState('')
  const [reviewRequested, setReviewRequested] = useState(false)
  const [order, setOrder] = useState('recent')
  const [dimension, setDimension] = useState<RatingDimension>('overall')
  const [minimum, setMinimum] = useState<number | ''>('')
  const [maximum, setMaximum] = useState<number | ''>('')
  const [selected, setSelected] = useState<Place | null>(null)
  const [editor, setEditor] = useState<(Partial<PlaceInput> & { id?: number }) | null>(null)
  const [draft, setDraft] = useState<Point | null>(null)
  const [lookupPoint, setLookupPoint] = useState<Point | null>(null)
  const [editorKey, setEditorKey] = useState(0)
  const [location, setLocation] = useState<Point | null>(null)
  const [locating, setLocating] = useState(false)
  const [directions, setDirections] = useState<Directions | null>(null)
  const [results, setResults] = useState<SearchResult[] | null>(null)
  const [mapTarget, setMapTarget] = useState<SearchResult | null>(null)
  const [choosingPoint, setChoosingPoint] = useState(false)
  const [mobileMap, setMobileMap] = useState(false)
  useEffect(() => {
    if (!menuOpen) return
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setMenuOpen(false); document.querySelector<HTMLButtonElement>('.mobile-menu-button')?.focus() }
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [menuOpen])

  useEffect(() => {
    let active = true
    async function boot() {
      try {
        await refreshCsrf()
        const current = await api<User>('/auth/me')
        if (active) { sessionEpoch.current++; setUser(current) }
      } catch (error) {
        if (active && !(error instanceof ApiError && error.status === 401)) setError(errorMessage(error))
      } finally { if (active) setBooting(false) }
    }
    void boot()
    return () => { active = false }
  }, [])

  const refresh = useCallback(async () => {
    const epoch = sessionEpoch.current
    const [nextPlaces, nextRoutes, nextCategories, nextLists, nextCheckins, settings, nextInbox] = await Promise.all([api<Place[]>('/places'), api<SavedRoute[]>('/routes'), loadCategories(), api<PlaceList[]>('/lists'), api<Checkin[]>('/checkins'), api<{ mode: PresenceMode }>('/presence/settings'), loadInbox()])
    if (epoch !== sessionEpoch.current) return
    setPlaces(nextPlaces); setRoutes(nextRoutes); setFeaturesReady(nextCategories.available)
    setLists(nextLists); setCheckins(nextCheckins); setPresenceMode(settings.mode); setInbox(nextInbox)
    if (nextCategories.available) {
      setCustomCategories(nextCategories.items)
      setCategory(current => current.startsWith('CUSTOM:') && !nextCategories.items.some(item => `CUSTOM:${item.id}` === current) ? '' : current)
    } else { setError(nextCategories.message) }
    setSelected(current => current ? nextPlaces.find(place => place.id === current.id) ?? null : null)
  }, [])

  useEffect(() => {
    if (!user) return
    let active = true
    async function load() {
      setLoading(true)
      try {
        const [nextPlaces, nextRoutes, nextCategories, nextLists, nextCheckins, settings, nextInbox] = await Promise.all([api<Place[]>('/places'), api<SavedRoute[]>('/routes'), loadCategories(), api<PlaceList[]>('/lists'), api<Checkin[]>('/checkins'), api<{ mode: PresenceMode }>('/presence/settings'), loadInbox()])
        if (active) {
          setPlaces(nextPlaces); setRoutes(nextRoutes); setFeaturesReady(nextCategories.available)
          setLists(nextLists); setCheckins(nextCheckins); setPresenceMode(settings.mode); setInbox(nextInbox)
          if (nextCategories.available) setCustomCategories(nextCategories.items)
          else setError(nextCategories.message)
        }
      } catch (error) { if (active) setError(errorMessage(error)) }
      finally { if (active) setLoading(false) }
    }
    void load()
    return () => { active = false }
  }, [user])

  useEffect(() => {
    if (!user) return
    const timer = setInterval(() => {
      if (document.hidden) return
      const epoch = sessionEpoch.current
      void loadInbox().then(next => { if (epoch === sessionEpoch.current) setInbox(next) })
    }, 60000)
    return () => clearInterval(timer)
  }, [user])
  const pendingInvites = inbox.lists.length + inbox.groups.length

  function startPlace(initial: Partial<PlaceInput> & { id?: number } = {}) {
    setReviewRequested(false)
    setMapTarget(null)
    setChoosingPoint(false)
    const point = initial.latitude !== undefined && initial.longitude !== undefined
      ? { latitude: initial.latitude, longitude: initial.longitude } : location
    const incomplete = !initial.addressParts?.street || !initial.addressParts.city || !initial.addressParts.postalCode || initial.category === 'OTHER'
    setEditorKey(current => current + 1); setLookupPoint(point && (!initial.id || incomplete) ? point : null)
    setEditor(initial); setDraft(point)
    setResults(null); setDirections(null); setTab('places'); setMobileMap(true)
  }
  function closeEditor() { setEditor(null); setDraft(null); setLookupPoint(null); setChoosingPoint(false) }
  function selectPlace(place: Place, review = false) { setReviewRequested(review); setSelected(place); closeEditor(); setTab('places'); setDirections(null); setMapTarget(null); setMobileMap(false) }
  function switchTab(next: typeof tab) { setMenuOpen(false); setTab(next); setSelected(null); closeEditor(); setDirections(null); setMapTarget(null); setMobileMap(false); setListToOpen(null) }
  function locate() {
    setError('')
    if (!navigator.geolocation) { setError('Tu navegador no permite obtener la ubicación'); return }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(position => {
      setLocation({ latitude: position.coords.latitude, longitude: position.coords.longitude }); setLocating(false)
      setTracking(true)
    }, error => {
      setLocating(false)
      setError(error.code === 1 ? 'Permiso de ubicación denegado. Puedes activarlo en tu navegador o elegir el punto en el mapa.'
        : error.code === 3 ? 'La ubicación ha tardado demasiado. Vuelve a intentarlo.'
          : 'No se pudo obtener tu ubicación. Puedes elegir un punto en el mapa.')
    }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 })
  }
  const filtered = places.filter(place => {
    const rating = place.ratings?.[dimension]
    const legacyAddress = place.addressParts?.extra ?? place.address
    return (!listFilter || lists.find(list => String(list.id) === listFilter)?.placeIds.includes(place.id)) && (!category || categoryValue(place) === category) &&
    searchable(`${place.name} ${place.address} ${place.notes}`).includes(searchable(query)) &&
    searchable(place.addressParts?.city || legacyAddress).includes(searchable(cityQuery)) &&
    searchable(place.addressParts?.postalCode || legacyAddress).includes(searchable(postalQuery)) &&
    (filter === 'ALL' || (filter === 'FAVORITE' ? place.favorite : filter === 'RECURRENT' ? place.recurrent : place.status === filter)) &&
    ((minimum === '' && maximum === '') || (rating != null &&
      (minimum === '' || rating >= minimum) && (maximum === '' || rating <= maximum)))
  }).sort((a, b) => {
    if (order === 'name') return a.name.localeCompare(b.name, i18n.resolvedLanguage)
    if (order === 'best' || order === 'worst') {
      const first = a.ratings?.[dimension]
      const second = b.ratings?.[dimension]
      if (first == null && second != null) return 1
      if (first != null && second == null) return -1
      if (first != null && second != null && first !== second) return (first - second) * (order === 'best' ? -1 : 1)
    }
    return b.id - a.id
  })
  const visited = places.filter(place => place.status === 'VISITED').length
  const ratingsAvailable = places.every(place => place.ratings != null)

  if (publicToken) return <PublicList token={publicToken} />
  if (booting) return <div className="boot"><MapPin size={32} /><h2>{t('Preparando tu mapa…')}</h2></div>
  if (!user) return <>{error && <div className="connection-error" role="alert">{t(error)}<button onClick={() => window.location.reload()}>{t('Reintentar')}</button></div>}<AuthScreen onLogin={current => { sessionEpoch.current++; setUser(current); setError('') }} /></>

  return <div className={`shell ${menuOpen ? 'menu-open' : ''}`}>
    {menuOpen && <button className="menu-backdrop" aria-label={t('Cerrar menú')} onClick={() => setMenuOpen(false)} />}
    <nav className="rail" aria-label={t('Navegación principal')}>
      <div className="rail-brand"><MapPin size={25} /></div>
      <button className={tab === 'places' ? 'active' : ''} title={t('Mis lugares')} aria-label={t('Mis lugares')} onClick={() => switchTab('places')}><Compass size={24} /><span>{t('Lugares')}</span></button>
      <button className={tab === 'routes' ? 'active' : ''} title={t('Mis rutas')} aria-label={t('Mis rutas')} onClick={() => switchTab('routes')}><Route size={24} /><span>{t('Rutas')}</span></button>
      <button className={tab === 'lists' ? 'active' : ''} title={t('Listas y etiquetas')} aria-label={t('Listas y etiquetas')} onClick={() => switchTab('lists')}><List size={24} /><span>{t('Listas')}</span>{!!inbox.lists.length && <i className="nav-badge" aria-label={t(inbox.lists.length === 1 ? '{{count}} invitación' : '{{count}} invitaciones', { count: inbox.lists.length })}>{inbox.lists.length}</i>}</button>
      <button className={tab === 'sharing' ? 'active' : ''} title={t('Compartir')} aria-label={t('Compartir')} onClick={() => switchTab('sharing')}><Share2 size={24} /><span>{t('Compartir')}</span>{!!inbox.groups.length && <i className="nav-badge" aria-label={t(inbox.groups.length === 1 ? '{{count}} invitación' : '{{count}} invitaciones', { count: inbox.groups.length })}>{inbox.groups.length}</i>}</button>
      <button className={tab === 'settings' ? 'active' : ''} title={t('Ajustes')} aria-label={t('Ajustes')} onClick={() => switchTab('settings')}><Settings size={24} /><span>{t('Ajustes')}</span></button>
      <div className="rail-bottom"><span className="avatar" title={user.displayName}>{user.displayName.slice(0, 1).toUpperCase()}</span><button title={t('Cerrar sesión')} aria-label={t('Cerrar sesión')} onClick={async () => {
        try {
          await api('/auth/logout', 'POST'); await refreshCsrf()
          sessionEpoch.current++
          setUser(null); setPlaces([]); setRoutes([]); setSelected(null); closeEditor(); setDirections(null)
          setResults(null); setLocation(null); setQuery(''); setFilter('ALL'); setCategory(''); setError(''); setTab('places')
          setMinimum(''); setMaximum(''); setDimension('overall'); setOrder('recent')
          setCustomCategories([]); setFeaturesReady(false); setCityQuery(''); setPostalQuery(''); setReviewRequested(false)
          setMapTarget(null); setMobileMap(false)
          setLists([]); setInbox(emptyInbox); setListFilter(''); setCheckins([]); setPresenceMode('OFF'); setTracking(false); setSearchCenter(null); setMenuOpen(false)
        } catch (error) { setError(errorMessage(error)) }
      }}><LogOut size={20} /></button></div>
    </nav>
    <main className="main">
      <header className="topbar"><button className="icon-button mobile-menu-button" aria-label={t(menuOpen ? 'Cerrar menú' : 'Abrir menú')} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X /> : <Menu />}{!menuOpen && pendingInvites > 0 && <i className="nav-badge">{pendingInvites}</i>}</button><div className="brand"><img src="/icon.svg" alt="" />entre sitios<span className="brand-dot">.</span><span className="brand-divider" /><span className="brand-subtitle">{t('Tu mapa, tus historias')}</span></div><div className="topbar-right"><span>{t('Hola,')} <strong>{user.displayName}</strong></span><Preferences /></div></header>
      {!ratingsAvailable && <div role="status" className="upgrade-notice">{t('Reinicia el backend para activar las nuevas valoraciones. Tus datos se conservan.')}</div>}
      {error && <div role="alert" className="global-error"><span>{t(error)}</span><button className="text-button" onClick={() => { setError(''); refresh().catch(error => setError(errorMessage(error))) }}>{t('Reintentar')}</button><button className="icon-button" aria-label={t('Cerrar error')} onClick={() => setError('')}><X size={16} /></button></div>}
      <div className={`workspace ${mobileMap ? 'show-map' : ''}`}>
        <aside className="sidebar">
          <MapSearch near={searchCenter ?? location} onResults={data => {
            closeEditor(); setSelected(null); setTab('places'); setDirections(null); setResults(data); setMapTarget(data[0] ?? null); setMobileMap(data.length > 0)
          }} />
          {tab === 'routes' ? <RoutePanel enabled={featuresReady} places={places} routes={routes} location={location} onLocate={locate} onRefresh={refresh} onDirections={setDirections} />
            : tab === 'settings' ? <><AccountPanel user={user} onChange={setUser} /><CategorySettings items={customCategories} onRefresh={refresh} /><section className="settings-panel"><h3>{t('Detección de visitas')}</h3><label>{t('Modo de detección')}<select value={presenceMode} onChange={event => {
              const mode = event.target.value as PresenceMode
              api('/presence/settings', 'PUT', { mode }).then(() => setPresenceMode(mode)).catch(error => setError(errorMessage(error)))
            }}><option value="OFF">{t('Desactivada')}</option><option value="ASK">{t('Preguntar antes de registrar')}</option><option value="AUTO">{t('Registrar automáticamente')}</option></select></label><p className="muted small">{t('Solo tras activar Mi ubicación, con la app abierta, precisión de hasta 15 m y 60 segundos casi encima del sitio. No se inventan valoraciones. Si varios sitios son indistinguibles, no se registra ninguno.')}</p>{tracking && <button className="secondary" onClick={() => setTracking(false)}>{t('Detener detección en esta sesión')}</button>}{user.admin && <AdminUsers user={user} onChange={setUser} />}{user.admin && <AdminBackup />}</section></>
            : tab === 'lists' ? <ListsPanel key={listToOpen ?? 'all'} initialId={listToOpen} user={user} invitations={inbox.lists} lists={lists} places={places} onRefresh={refresh} onFocus={(result, id) => {
              const owned = places.find(place => place.id === id)
              if (owned) selectPlace(owned)
              else { setMapTarget(result); setMobileMap(true) }
            }} />
            : tab === 'sharing' ? <SharingPanel user={user} invitations={inbox.groups} lists={lists} privatePlaces={places} routes={routes} onRefresh={refresh} onOpenList={id => { switchTab('lists'); setListToOpen(id) }} initialLink="" near={searchCenter ?? location} />
            : selected && !editor ? <PlaceDetail key={selected.id} place={selected} checkins={checkins.filter(checkin => checkin.placeId === selected.id)} reviewRequested={reviewRequested} onGroups={() => switchTab('sharing')} onClose={() => setSelected(null)} onEdit={() => startPlace(selected)} onAdd={() => startPlace()} onChange={refresh} onDelete={() => {
              if (!window.confirm(t('¿Eliminar "{{name}}" y todas sus visitas? Esta acción no se puede deshacer.', { name: selected.name }))) return
              api(`/places/${selected.id}`, 'DELETE').then(async () => { setSelected(null); await refresh() }).catch(error => setError(errorMessage(error)))
            }} />
              : <>
                <div className="sidebar-heading"><span className="eyebrow">{t('TU PEQUEÑO ATLAS PERSONAL')}</span><div className="places-heading"><h1>{t('Mis lugares')}<span className="heading-dot">.</span></h1><button className="small-button add-place" title={t('Añadir lugar')} aria-label={t('Añadir lugar')} onClick={() => startPlace()}><Plus size={21} /></button></div><p>{t('Los de siempre y los que están por descubrir.')}</p>
                  <div className="stats"><div><strong>{places.length}</strong><span>{t('guardados')}</span></div><div><strong>{visited}</strong><span>{t('visitados')}</span></div><div><strong>{places.length - visited}</strong><span>{t('por descubrir')}</span></div></div>
                </div>
                <div className="sidebar-tools">
                  <label>{t('Filtrar por lista')}<select value={listFilter} onChange={event => setListFilter(event.target.value)}><option value="">{t('Todas las listas')}</option>{lists.filter(list => list.owned).map(list => <option key={list.id} value={list.id}>{list.name}</option>)}</select></label>
                  <div className="search-form"><label>{t('Filtrar mis sitios guardados')}</label><div className="search-box"><Search size={18} /><input aria-label={t('Filtrar mis sitios guardados')} value={query} maxLength={120} onChange={event => { setQuery(event.target.value); setResults(null) }} placeholder={t('Nombre, calle o notas…')} /></div>
                    <div className="form-row location-filters"><label>{t('Ciudad / municipio')}<input aria-label={t('Buscar por ciudad')} value={cityQuery} maxLength={60} onChange={event => { setCityQuery(event.target.value); setResults(null) }} placeholder={t('Por ejemplo, Santiago')} /></label><label>{t('Código postal')}<input aria-label={t('Buscar por código postal')} value={postalQuery} maxLength={20} onChange={event => { setPostalQuery(event.target.value); setResults(null) }} /></label></div>
                  </div>
                  <div className="filter-tabs">{filters.map(item => <button key={item.value} className={filter === item.value ? 'active' : ''} onClick={() => { setFilter(item.value); setResults(null) }}>{t(item.label)}</button>)}</div>
                  <div className="list-options"><label><Layers size={14} /><select aria-label={t('Filtrar categoría')} value={category} onChange={event => setCategory(event.target.value)}><option value="">{t('Todas las categorías')}</option>{Object.entries(categories).filter(([value]) => value !== 'CUSTOM').map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}{customCategories.map(item => <option key={item.id} value={`CUSTOM:${item.id}`}>{item.name}</option>)}</select></label><label><ArrowDownUp size={14} /><select aria-label={t('Ordenar lugares')} value={order} onChange={event => setOrder(event.target.value)}><option value="recent">{t('Recientes')}</option><option value="name">{t('A–Z')}</option><option value="best" disabled={!ratingsAvailable}>{t('Mejor nota')}</option><option value="worst" disabled={!ratingsAvailable}>{t('Peor nota')}</option></select></label></div>
                  <details className="rating-filters" open={minimum !== '' || maximum !== '' || order === 'best' || order === 'worst' ? true : undefined}>
                    <summary>{t('Mis valoraciones')}</summary>
                    <fieldset disabled={!ratingsAvailable}>
                    <label>{t('Valorar por')}<select value={dimension} onChange={event => { setDimension(event.target.value as RatingDimension); setResults(null) }}>{Object.entries(ratingDimensions).map(([key, label]) => <option key={key} value={key}>{t(label)}</option>)}</select></label>
                    <div className="form-row"><label>{t('Nota mínima')}<select value={minimum} onChange={event => { const value = event.target.value === '' ? '' : Number(event.target.value); setMinimum(value); if (value !== '' && maximum !== '' && value > maximum) setMaximum(value); setResults(null) }}><option value="">{t('Sin mínimo')}</option>{Array.from({ length: 10 }, (_, index) => <option value={index + 1} key={index}>{index + 1}</option>)}</select></label><label>{t('Nota máxima')}<select value={maximum} onChange={event => { const value = event.target.value === '' ? '' : Number(event.target.value); setMaximum(value); if (value !== '' && minimum !== '' && value < minimum) setMinimum(value); setResults(null) }}><option value="">{t('Sin máximo')}</option>{Array.from({ length: 10 }, (_, index) => <option value={index + 1} key={index}>{index + 1}</option>)}</select></label></div>
                    <p>{t('Las notas son medias de tus visitas. Sin valorar no es un cero.')}</p>
                    {(minimum !== '' || maximum !== '') && <button className="text-button" onClick={() => { setMinimum(''); setMaximum('') }}>{t('Quitar filtro de notas')}</button>}
                    </fieldset>
                  </details>
                </div>
                <div className="place-list">
                  {results !== null ? <><div className="section-title"><h3>{t('En el mapa')}</h3><button className="text-button" onClick={() => { setResults(null); setMapTarget(null) }}><X size={14} /> {t('Cerrar')}</button></div>{!results.length && <p className="muted">{t('No hemos encontrado resultados. Prueba con la ciudad o añade el punto manualmente.')}</p>}{results.map((result, index) => <article className="map-result" key={index}><button className="search-result" onClick={() => { setMapTarget({ ...result }); setMobileMap(true) }}><span className="result-icon"><MapPin size={20} /></span><span><strong>{result.name}</strong><small>{result.address}</small><small>{t('Ver en el mapa')}</small></span></button><button className="small-button" aria-label={t('Guardar {{name}}', { name: result.name })} onClick={() => startPlace(result)}><Plus size={18} /></button></article>)}</>
                    : loading ? <div className="empty-mini"><Compass /><p>{t('Cargando tus lugares…')}</p></div>
                      : !filtered.length ? <div className="empty-state"><div className="empty-art"><MapPin size={36} /><span className="art-dot one" /><span className="art-dot two" /></div><h2>{t(places.length ? 'Aquí no hay sitios todavía' : 'El primer sitio lo eliges tú')}</h2><p>{t(places.length ? 'Prueba otros filtros o busca algo nuevo en el mapa.' : 'Busca tu bar favorito, ese café pendiente o haz clic en el mapa. Tu historia empieza con un lugar.')}</p><button className="primary" onClick={() => startPlace()}><Plus size={17} /> {t('Guardar un lugar')}</button></div>
                        : <><div className="list-count">{t(filtered.length === 1 ? '{{count}} lugar en tu mapa' : '{{count}} lugares en tu mapa', { count: filtered.length })}</div>{filtered.map(place => <article className="place-card" key={place.id}><button className="place-card-main" onClick={() => selectPlace(place)}>
                          <div className={`place-thumbnail category-${place.category.toLowerCase()} ${place.photos?.length ? 'has-photo' : ''}`}>{place.photos?.length ? <img src={thumbnail(place.photos[0], 160)} alt="" loading="lazy" decoding="async" /> : <MapPin size={24} />}<span>{place.category === 'CUSTOM' ? place.customCategoryName : t(categories[place.category])}</span></div>
                          <div className="place-card-info"><div className="place-card-title"><strong>{place.name}</strong>{place.favorite && <Heart size={14} className="favorite-heart" />}</div><p>{place.address || t('Punto elegido en el mapa')}</p><div className="tags"><span className={`tag ${place.status === 'VISITED' ? 'green' : 'orange'}`}>{place.status === 'VISITED' ? <><Check size={11} /> {t('He ido')}</> : t('Quiero ir')}</span>{place.recurrent && <Repeat2 size={14} />}</div><span className="card-rating">{t(ratingDimensions[dimension])}: {place.ratings?.[dimension]?.toLocaleString(numericLocale(), { maximumFractionDigits: 1 }) ?? t(place.ratings == null ? 'Valoraciones no disponibles' : 'Sin valorar')}{place.ratings?.[dimension] != null && '/10'}</span></div><ArrowRight size={15} className="card-arrow" />
                        </button><button className="card-review-action" disabled={!ratingsAvailable} onClick={() => selectPlace(place, true)}><Plus size={13} />{t('Valorar este lugar')}</button></article>)}</>}
                </div>
                <div className="sidebar-footer"><span className="status-dot" /> {t('Solo tú puedes ver tus notas y recuerdos.')}</div>
              </>}
        </aside>
        <section className="map-area">
          <MapView lists={lists} listFilter={tab === 'places' ? listFilter : ''} places={tab === 'places' ? filtered : places} selected={selected} location={location} draft={draft} directions={directions} target={mapTarget} picking={editor !== null} onCenter={setSearchCenter} onMapPoint={point => {
            setSelected(null); setDirections(null); setMapTarget({ ...point, name: t('Punto elegido en el mapa'), category: 'OTHER', address: '', addressParts: { ...emptyAddress } })
          }} onSelect={selectPlace} onPick={point => { setDraft(point); setLookupPoint(point); setChoosingPoint(false) }} />
          {mapTarget && !editor && <div className="map-target-card"><button className="icon-button" aria-label={t('Cerrar resultado')} onClick={() => setMapTarget(null)}><X size={16} /></button><strong>{mapTarget.name}</strong><p className="muted small">{mapTarget.address}</p><p className="small">{t('¿Ya has ido o quieres ir?')}</p><div className="form-actions"><button className="secondary" onClick={() => startPlace({ ...mapTarget, status: 'WANT_TO_GO' })}><Plus size={16} />{t('Quiero ir')}</button><button className="primary" onClick={() => startPlace({ ...mapTarget, status: 'VISITED' })}><Check size={16} />{t('Ya he ido')}</button></div></div>}
          <div className="map-label"><span className="status-dot" />{t(directions ? 'Tu ruta personalizada' : editor ? 'Elige un punto en el mapa' : 'Un mundo de sitios por descubrir')}</div>
          <div className="map-actions">{choosingPoint ? <button className="map-action" onClick={() => setChoosingPoint(false)}><X size={18} />{t('Volver al formulario')}</button> : <button className="map-action" onClick={locate} disabled={locating}><LocateFixed size={18} /><span>{t(locating ? 'Localizando…' : 'Mi ubicación')}</span></button>}</div>
          {!editor && !mapTarget && <div className="map-legend"><span><i className="visited" /> {t('He ido')}</span><span><i className="pending" /> {t('Quiero ir')}</span><span><i className="location" /> {t('Estoy aquí')}</span></div>}
          {editor && <PlaceForm key={editorKey} initial={editor} point={draft} lookupPoint={lookupPoint} customCategories={customCategories} lists={lists} onListsChange={refresh} enabled={featuresReady} pickingPoint={choosingPoint} onChoosePoint={() => setChoosingPoint(true)} onClose={closeEditor}           onSave={async (input, id, media) => {
            const epoch = sessionEpoch.current
            const saved = await api<Place>(id ? `/places/${id}/entry` : '/places/entry', id ? 'PUT' : 'POST', media ?? input)
            if (epoch !== sessionEpoch.current) throw new Error('La sesión ha cambiado. Vuelve a iniciar sesión.')
            setSelected(saved); setReviewRequested(false); setQuery(''); setCityQuery(''); setPostalQuery(''); setCategory(''); setFilter('ALL'); setMinimum(''); setMaximum(''); setMobileMap(false)
            setListFilter('')
            void refresh().catch(error => { if (epoch === sessionEpoch.current) setError(errorMessage(error)) }); return saved
          }} />}
        </section>
      </div>
      <PresenceDetection key={user.id} places={places} mode={presenceMode} enabled={tracking} onRegistered={refresh} />
      <button className="mobile-toggle" onClick={() => setMobileMap(!mobileMap)}>{mobileMap ? <Layers size={18} /> : <MapPin size={18} />}{t(mobileMap ? 'Ver lista' : 'Ver mapa')}</button>
    </main>
  </div>
}
