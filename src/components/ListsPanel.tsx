import { useEffect, useState } from 'react'
import { thumbnail } from '../thumbnail'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, Check, LogOut, MapPin, Plus, Search, Settings, Trash2, UserPlus, X } from 'lucide-react'
import { api, ApiError, errorMessage } from '../api'
import { categories, detailedRatings, emptyAddress, ratingDimensions } from '../models'
import type { ListContents, ListInvitation, ListSite, Place, PlaceList, ReviewGroup, SearchResult, User } from '../models'
import { formatVisitDate, numericLocale } from '../i18n'
import MapLinks from './MapLinks'
import ListIconPicker from './ListIconPicker'
import { PhotoStrip } from './VisitMedia'
import { iconSymbol } from '../listIcons'

function useContents(path: string | null) {
  const [contents, setContents] = useState<ListContents | null>(null)
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)
  useEffect(() => {
    if (!path) { setContents(null); return }
    const controller = new AbortController()
    let pending = false
    async function load(onlyVisible = false) {
      if (pending || (onlyVisible && document.hidden)) return
      pending = true
      try {
        const result = await api<ListContents>(path!, 'GET', undefined, controller.signal)
        if (!controller.signal.aborted) { setContents(result); setError('') }
      } catch (error) {
        if (!controller.signal.aborted) {
          if (error instanceof ApiError && [401, 403, 404].includes(error.status)) setContents(null)
          setError(errorMessage(error))
        }
      } finally { pending = false }
    }
    void load()
    const timer = setInterval(() => void load(true), 15000)
    return () => { controller.abort(); clearInterval(timer) }
  }, [path, version])
  return { contents, error, reload: () => setVersion(value => value + 1) }
}

function SiteCard({ site, showReviews, onFocus, onRemove, busy }: { site: ListSite; showReviews: boolean; onFocus: () => void; onRemove?: () => void; busy: boolean }) {
  const { t } = useTranslation()
  const photos = site.reviews.flatMap(review => review.photos)
  const gallery = photos.length ? photos.map(photo => ({ url: photo.url, name: photo.name })) : site.photos.map(url => ({ url, name: site.name }))
  return <article className="list-site-card">
    <div className="list-site-head">
      <button type="button" className="list-site-main" onClick={onFocus}>
        {gallery.length ? <img className="list-site-thumb" src={thumbnail(gallery[0].url, 160)} alt="" loading="lazy" decoding="async" /> : <span className="list-site-thumb empty"><MapPin size={20} /></span>}
        <span><strong>{site.name}</strong><small>{site.category === 'CUSTOM' ? site.categoryLabel : t(categories[site.category])}{site.address && ` · ${site.address}`}</small></span>
      </button>
      {site.rating != null && <span className={`rating-badge ${site.rating < 5 ? 'low' : ''}`}>{site.rating.toLocaleString(numericLocale(), { maximumFractionDigits: 1 })}<small>/10</small></span>}
      {onRemove && <button type="button" className="icon-button" disabled={busy} aria-label={t('Quitar de la lista')} onClick={onRemove}><Trash2 size={15} /></button>}
    </div>
    {gallery.length > 1 && <PhotoStrip photos={gallery} limit={5} />}
    {showReviews && site.reviews.length > 0 && <details className="list-reviews"><summary>{t(site.reviews.length === 1 ? '{{count}} reseña' : '{{count}} reseñas', { count: site.reviews.length })}</summary>
      {site.reviews.map((review, index) => <div className="list-review" key={index}>
        <div className="section-title"><strong>{formatVisitDate(review.visitedOn)}</strong><span className={`rating-badge ${review.rating < 5 ? 'low' : ''}`}>{review.rating}<small>/10</small></span></div>
        {detailedRatings.some(({ field }) => review[field] != null) && <div className="rating-breakdown">{detailedRatings.map(({ field, dimension }) => <div key={field}><span>{t(ratingDimensions[dimension])}</span><strong>{review[field] ?? '—'}<small>/10</small></strong></div>)}</div>}
        {review.notes && <p className="visit-notes">{review.notes}</p>}
        <p className="muted small">{t(review.wouldReturn ? 'Sí volvería' : 'No repetiría')}</p>
      </div>)}
    </details>}
  </article>
}

export default function ListsPanel({ user, invitations, lists, places, initialId = null, onRefresh, onFocus }: {
  user: User; invitations: ListInvitation[]; lists: PlaceList[]; places: Place[]; initialId?: number | null
  onRefresh: () => Promise<void>; onFocus: (result: SearchResult, ownedPlaceId?: number) => void
}) {
  const { t } = useTranslation()
  const [selectedId, setSelectedId] = useState<number | null>(initialId)
  const [settings, setSettings] = useState(false)
  const [groups, setGroups] = useState<ReviewGroup[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('')
  const [scope, setScope] = useState<'ALL' | 'MINE' | 'SHARED'>('ALL')
  const [creating, setCreating] = useState(false)
  const [adding, setAdding] = useState('')
  const [invite, setInvite] = useState('')
  const selected = lists.find(list => list.id === selectedId)
  const { contents, error: loadError, reload } = useContents(selected ? `/lists/${selected.id}` : null)
  useEffect(() => {
    const controller = new AbortController()
    api<ReviewGroup[]>('/groups', 'GET', undefined, controller.signal).then(setGroups).catch(() => undefined)
    return () => controller.abort()
  }, [])
  async function run(action: () => Promise<void>) {
    setBusy(true); setError('')
    try { await action(); await onRefresh(); reload() } catch (error) { setError(errorMessage(error)) } finally { setBusy(false) }
  }
  function open(id: number) { setSelectedId(id); setSettings(false); setAdding(''); setError('') }
  const normalized = filter.trim().toLocaleLowerCase()
  const visible = lists.filter(list => (scope === 'ALL' || (scope === 'MINE') === list.owned) && (!normalized || list.name.toLocaleLowerCase().includes(normalized)))

  if (selected) {
    const owned = selected.owned
    const candidates = places.filter(place => !selected.placeIds.includes(place.id) && (!adding.trim() || place.name.toLocaleLowerCase().includes(adding.trim().toLocaleLowerCase())))
    return <section className="lists-panel">
      <div className="list-detail-top">
        <button className="text-button" onClick={() => setSelectedId(null)}><ArrowLeft size={16} />{t('Mis listas')}</button>
        <button className={`icon-button ${settings ? 'active' : ''}`} aria-label={t('Ajustes de la lista')} title={t('Ajustes de la lista')} aria-expanded={settings} onClick={() => setSettings(!settings)}><Settings size={18} /></button>
      </div>
      <div className="list-hero"><span className="list-hero-icon">{iconSymbol(contents?.icon ?? selected.icon) || '📋'}</span><div>
        <h2>{contents?.name ?? selected.name}</h2>
        <p className="muted small">{t(selected.placeIds.length === 1 ? '{{count}} sitio' : '{{count}} sitios', { count: selected.placeIds.length })} · {owned ? t('Mi lista') : t('De {{name}}', { name: selected.ownerName })}
          {selected.members.filter(member => member.state === 'ACCEPTED').length > 0 && ` · ${t('Compartida con {{count}}', { count: selected.members.filter(member => member.state === 'ACCEPTED').length })}`}</p>
      </div></div>
      {(error || loadError) && <p className="form-error" role="alert">{t(error || loadError)}</p>}

      {settings && <div className="list-settings">
        {owned ? <>
          <form key={`rename-${selected.id}-${selected.icon}`} className="inline-form" onSubmit={event => {
            event.preventDefault(); const data = new FormData(event.currentTarget)
            void run(() => api(`/lists/${selected.id}`, 'PUT', { name: String(data.get('name')), icon: String(data.get('icon')) }))
          }}><ListIconPicker initial={selected.icon} /><input name="name" aria-label={t('Nombre de la lista')} required maxLength={120} defaultValue={selected.name} /><button className="secondary" disabled={busy}>{t('Guardar')}</button></form>

          <h3>{t('Personas')}</h3>
          <p className="muted small">{t('Invita por correo a alguien registrado. Cuando acepte verá los sitios, tus reseñas y tus fotos de esta lista (nunca facturas, gastos, acompañantes ni notas privadas).')}</p>
          <form className="inline-form" onSubmit={event => {
            event.preventDefault()
            void run(async () => { await api(`/lists/${selected.id}/members`, 'POST', { email: invite.trim() }); setInvite('') })
          }}><input type="email" required maxLength={254} value={invite} onChange={event => setInvite(event.target.value)} placeholder={t('correo@ejemplo.com')} aria-label={t('Correo de la persona')} /><button className="primary" disabled={busy}><UserPlus size={15} />{t('Invitar')}</button></form>
          {selected.members.map(member => <div className="member-row" key={member.userId}>
            <span className="avatar small">{member.name.slice(0, 1).toUpperCase()}</span>
            <span><strong>{member.name}</strong><small>{member.email}</small></span>
            <span className={`tag ${member.state === 'PENDING' ? 'orange' : 'green'}`}>{t(member.state === 'PENDING' ? 'Pendiente' : 'Aceptada')}</span>
            <button className="icon-button" disabled={busy} aria-label={t(member.state === 'PENDING' ? 'Cancelar invitación' : 'Quitar acceso')} onClick={() => void run(() => api(`/lists/${selected.id}/members/${member.userId}`, 'DELETE'))}><X size={15} /></button>
          </div>)}
          {!selected.members.length && <p className="muted small">{t('Nadie más ve esta lista.')}</p>}

          <h3>{t('Grupos')}</h3>
          <p className="muted small">{t('Todos los miembros del grupo verán la lista sin tener que aceptar nada.')}</p>
          {groups.length ? <div className="chip-row">{groups.map(group => {
            const on = selected.groupIds.includes(group.id)
            return <button type="button" key={group.id} className={`chip toggle ${on ? 'on' : ''}`} disabled={busy} aria-pressed={on}
              onClick={() => void run(() => api(`/groups/${group.id}/lists${on ? `/${selected.id}` : ''}`, on ? 'DELETE' : 'POST', on ? undefined : { listId: selected.id }))}>{on && <Check size={12} />}{group.name}</button>
          })}</div> : <p className="muted small">{t('Aún no tienes grupos. Créalos en Compartir.')}</p>}

          <h3>{t('Enlace público')}</h3>
          <label className="checkbox"><input type="checkbox" disabled={busy} checked={selected.publicToken !== null} onChange={event => {
            const enabled = event.target.checked
            void run(() => api(`/lists/${selected.id}/sharing`, 'PUT', { publicEnabled: enabled, emails: selected.members.map(member => member.email), groupIds: selected.groupIds }))
          }} />{t('Cualquiera con el enlace ve nombres y ubicaciones (sin reseñas ni fotos)')}</label>
          {selected.publicToken && <MapLinks list name={selected.name} urls={[`${window.location.origin}/?list=${encodeURIComponent(selected.publicToken)}`]} />}

          <button className="text-button danger" disabled={busy} onClick={() => {
            if (window.confirm(t('¿Eliminar la lista? Los sitios se conservan.'))) void run(async () => { await api(`/lists/${selected.id}`, 'DELETE'); setSelectedId(null) })
          }}><Trash2 size={14} />{t('Eliminar lista')}</button>
        </> : <>
          <p className="muted small">{t(selected.access === 'GROUP' ? 'La ves porque está compartida con uno de tus grupos.' : 'Te la compartió {{name}}. Solo quien la creó puede cambiarla.', { name: selected.ownerName })}</p>
          {selected.access === 'DIRECT' && <button className="text-button danger" disabled={busy} onClick={() => {
            if (window.confirm(t('¿Salir de esta lista? Dejarás de verla.'))) void run(async () => { await api(`/lists/${selected.id}/membership`, 'DELETE'); setSelectedId(null) })
          }}><LogOut size={14} />{t('Salir de la lista')}</button>}
        </>}
      </div>}

      {owned && <div className="list-add">
        <div className="search-box"><Plus size={16} /><input value={adding} onChange={event => setAdding(event.target.value)} placeholder={t('Añadir uno de mis sitios…')} aria-label={t('Añadir uno de mis sitios…')} /></div>
        {adding.trim() && <div className="list-suggestions inline">{candidates.slice(0, 6).map(place => <button type="button" key={place.id} disabled={busy}
          onClick={() => void run(async () => { await api(`/lists/${selected.id}/places`, 'POST', { placeId: place.id }); setAdding('') })}><MapPin size={14} />{place.name}<small>{place.addressParts?.city || place.address}</small></button>)}
          {!candidates.length && <small className="muted">{t('No hay sitios con ese nombre')}</small>}</div>}
      </div>}

      {!contents && !loadError && <p className="muted">{t('Cargando…')}</p>}
      {contents && !contents.places.length && <div className="empty-mini"><MapPin /><p>{t(owned ? 'Lista vacía. Añade sitios aquí arriba o desde el formulario de cada sitio.' : 'Todavía no hay sitios en esta lista.')}</p></div>}
      {contents?.places.map(site => <SiteCard key={site.id} site={site} busy={busy} showReviews
        onFocus={() => onFocus({ name: site.name, category: site.category, address: site.address, latitude: site.latitude, longitude: site.longitude, addressParts: { ...emptyAddress, extra: site.address } }, owned ? site.id : undefined)}
        onRemove={owned ? () => void run(() => api(`/lists/${selected.id}/places/${site.id}`, 'DELETE')) : undefined} />)}
    </section>
  }

  return <section className="lists-panel">
    <div className="section-title"><h2>{t('Listas y etiquetas')}</h2><button className="small-button" aria-expanded={creating} onClick={() => setCreating(!creating)}><Plus size={16} />{t('Nueva')}</button></div>
    {error && <p className="form-error" role="alert">{t(error)}</p>}
    {invitations.length > 0 && <div className="invitation-box"><h3>{t('Invitaciones')}</h3>
      {invitations.map(item => <div className="invitation" key={item.id}>
        <span className="list-hero-icon small">{iconSymbol(item.icon) || '📋'}</span>
        <span><strong>{item.name}</strong><small>{t(item.placeCount === 1 ? '{{name}} te invita · {{count}} sitio' : '{{name}} te invita · {{count}} sitios', { name: item.ownerName, count: item.placeCount })}</small></span>
        <button className="icon-button" disabled={busy} aria-label={t('Rechazar')} title={t('Rechazar')} onClick={() => void run(() => api(`/invitations/lists/${item.id}`, 'POST', { accept: false }))}><X size={16} /></button>
        <button className="small-button" disabled={busy} onClick={() => void run(async () => { await api(`/invitations/lists/${item.id}`, 'POST', { accept: true }); open(item.id) })}><Check size={15} />{t('Aceptar')}</button>
      </div>)}
    </div>}
    {creating && <form className="inline-form" onSubmit={event => {
      event.preventDefault(); const form = event.currentTarget; const data = new FormData(form)
      void run(async () => { const id = await api<number>('/lists', 'POST', { name: String(data.get('name')), icon: String(data.get('icon')) }); form.reset(); setCreating(false); open(id) })
    }}><ListIconPicker /><input name="name" required maxLength={120} autoFocus aria-label={t('Nombre de la lista')} placeholder={t('No volver, tiendas, sitios JP…')} /><button className="primary" disabled={busy}>{t('Crear')}</button></form>}
    {lists.length > 4 && <div className="search-box"><Search size={16} /><input value={filter} onChange={event => setFilter(event.target.value)} placeholder={t('Buscar lista…')} aria-label={t('Buscar lista…')} /></div>}
    {lists.some(list => !list.owned) && <div className="segmented-tabs">{([['ALL', 'Todas'], ['MINE', 'Mías'], ['SHARED', 'Compartidas conmigo']] as const).map(([value, label]) => <button key={value} className={scope === value ? 'active' : ''} onClick={() => setScope(value)}>{t(label)}</button>)}</div>}
    {!lists.length && <div className="empty-mini"><p>{t('Crea listas como «Quiero volver», «No volver» o «Sitios JP». Un sitio puede estar en varias, y puedes compartirlas.')}</p></div>}
    <div className="list-grid">{visible.map(list => {
      const people = list.members.filter(member => member.state === 'ACCEPTED').length
      return <button className="list-tile" key={list.id} onClick={() => open(list.id)}>
        <span className="list-hero-icon small">{iconSymbol(list.icon) || '📋'}</span>
        <span className="list-tile-text"><strong>{list.name}</strong><small>{t(list.placeIds.length === 1 ? '{{count}} sitio' : '{{count}} sitios', { count: list.placeIds.length })}
          {list.owned ? (people || list.groupIds.length || list.publicToken ? ` · ${t('Compartida')}` : '') : ` · ${t('De {{name}}', { name: list.ownerName })}`}</small></span>
      </button>
    })}</div>
    {lists.length > 0 && !visible.length && <p className="muted">{t('No hay listas con ese nombre.')}</p>}
    <p className="muted small">{t('Hola {{name}}: un sitio puede estar en varias listas. Al compartirlas, los cambios se ven automáticamente.', { name: user.displayName })}</p>
  </section>
}

export function PublicList({ token }: { token: string }) {
  const { t } = useTranslation()
  const { contents, error } = useContents(`/public/lists/${encodeURIComponent(token)}`)
  return <main className="public-list"><a href="/">{t('Ir a mi mapa')}</a><h1>{iconSymbol(contents?.icon)} {contents?.name ?? t('Lista compartida')}</h1>
    <p className="muted">{t('La lista se actualiza cada 15 segundos mientras está abierta y visible.')}</p>
    {error && <p role="alert" className="form-error">{t(error)}</p>}
    {contents?.places.map((site: ListSite) => <article className="group-card" key={site.id}><h2>{site.name}</h2><p>{site.address}</p><MapLinks name={site.name} urls={[`https://www.google.com/maps/search/?api=1&query=${site.latitude},${site.longitude}`]} /></article>)}
  </main>
}
