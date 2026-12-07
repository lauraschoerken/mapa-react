import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MediaGallery } from './VisitMedia'
import { ArrowLeft, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { api, errorMessage } from '../api'
import type { GroupPlace, Place, Point, ReviewGroup, ReviewInput, SavedRoute, SharedReview, User } from '../models'
import { categories, detailedRatings, ratingDimensions, today } from '../models'
import { formatVisitDate, numericLocale } from '../i18n'
import RatingFields from './RatingFields'
import MapsExchange from './MapsExchange'

export default function SharingPanel({ user, privatePlaces, routes, onRefresh, initialLink, near }: {
  user: User; privatePlaces: Place[]; routes: SavedRoute[]; onRefresh: () => Promise<void>; initialLink: string; near: Point | null
}) {
  const { t } = useTranslation()
  const [groups, setGroups] = useState<ReviewGroup[]>([])
  const [shared, setShared] = useState<SharedReview[]>([])
  const [selected, setSelected] = useState<ReviewGroup | null>(null)
  const [places, setPlaces] = useState<GroupPlace[]>([])
  const [reviewing, setReviewing] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [joining, setJoining] = useState(false)
  const [showMaps, setShowMaps] = useState(!!initialLink)
  const [feed, setFeed] = useState('ALL')
  useEffect(() => {
    let active = true
    Promise.all([api<ReviewGroup[]>('/groups'), api<SharedReview[]>('/shared')]).then(([nextGroups, nextShared]) => {
      if (active) { setGroups(nextGroups); setShared(nextShared) }
    }).catch(error => { if (active) setError(errorMessage(error)) }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])
  async function refresh(groupId?: number) {
    const [nextGroups, nextShared] = await Promise.all([api<ReviewGroup[]>('/groups'), api<SharedReview[]>('/shared')])
    setGroups(nextGroups); setShared(nextShared)
    if (groupId !== undefined) {
      setPlaces(await api<GroupPlace[]>(`/groups/${groupId}/places`))
      setSelected(nextGroups.find(group => group.id === groupId) ?? null)
    }
  }
  async function run(action: () => Promise<void>) {
    setBusy(true); setError('')
    try { await action() } catch (error) { setError(errorMessage(error)) } finally { setBusy(false) }
  }
  function reviewCard(review: SharedReview, canRemove: boolean, compact = false) {
    return <article className="shared-review" key={review.id}>
      <div className="section-title"><strong>{compact ? review.senderName : review.name}</strong><span className={`rating-badge ${review.rating < 5 ? 'low' : ''}`}>{review.rating}<small>/10</small></span></div>
      <p className="muted small">{!compact && `${review.senderName} · `}{formatVisitDate(review.visitedOn)}{review.recipientName && ` → ${review.recipientName}`}</p>
      {!compact && <><div className="tags"><span className="tag">{t(review.groupPlaceId ? 'Compartida en grupo' : review.senderId === user.id ? 'Enviada' : 'Recibida')}</span><span className="tag">{review.category === 'CUSTOM' ? review.categoryLabel : t(categories[review.category])}</span></div><p className="muted small">{review.address || `${review.latitude.toFixed(5)}, ${review.longitude.toFixed(5)}`}</p></>}
      <div className="rating-breakdown">{detailedRatings.map(({ field, dimension }) => <div key={field}><span>{t(ratingDimensions[dimension])}</span><strong>{review[field] ?? '—'}<small>/10</small></strong></div>)}</div>
      {review.notes && <p className="visit-notes">{review.notes}</p>}
      <MediaGallery attachments={review.attachments ?? []} />
      <p className="muted small">{t(review.wouldReturn ? 'Sí volvería' : 'No repetiría')}</p>
      {canRemove && <button className="text-button danger" disabled={busy} onClick={() => {
        if (!window.confirm(t('¿Retirar esta valoración compartida?'))) return
        void run(async () => { await api(`/shared/${review.id}`, 'DELETE'); await refresh(selected?.id) })
      }}><Trash2 size={14} />{t('Retirar valoración')}</button>}
    </article>
  }
  return <section className="sharing-panel">
    <div className="section-title"><h2>{t('Compartir')}</h2><button className="icon-button" aria-label={t('Actualizar compartidas')} disabled={busy} onClick={() => void run(() => refresh(selected?.id))}><RefreshCw size={18} /></button></div>
    <div className="segmented-tabs"><button className={!showMaps ? 'active' : ''} onClick={() => setShowMaps(false)}>{t('Valoraciones y grupos')}</button><button className={showMaps ? 'active' : ''} onClick={() => setShowMaps(true)}>{t('Mapas y archivos')}</button></div>
    {showMaps ? <MapsExchange places={privatePlaces} routes={routes} onRefresh={onRefresh} initialLink={initialLink} near={near} /> : <>
    <p className="muted">{t('Tus lugares siguen siendo privados. Comparte solo las visitas que elijas.')}</p>
    {error && <div className="form-error" role="alert">{t(error)}</div>}
    {selected ? <>
      <button className="text-button" disabled={busy} onClick={() => { setSelected(null); setPlaces([]); setReviewing(null) }}><ArrowLeft size={16} />{t('Mis grupos')}</button>
      <h3>{selected.name}</h3><p className="muted small">{t(selected.memberCount === 1 ? '{{count}} miembro' : '{{count}} miembros', { count: selected.memberCount })}</p>
      {selected.inviteCode && <div className="reverse-result"><label>{t('Código de invitación')}<input readOnly value={selected.inviteCode} onFocus={event => event.currentTarget.select()} /></label><p className="muted small">{t('Envía este código en privado. Solo el creador puede generar invitaciones.')}</p><button className="text-button" disabled={busy} onClick={() => {
        if (!window.confirm(t('¿Renovar el código? El anterior dejará de funcionar.'))) return
        void run(async () => { await api(`/groups/${selected.id}/invite`, 'POST'); await refresh(selected.id) })
      }}>{t('Renovar invitación')}</button></div>}
      <p className="muted small">{t('Puedes añadir sitios desde el formulario de alta, con o sin valoración. Los miembros pueden valorarlos sin modificar tu diario privado.')}</p>
      {!places.length && <p className="muted">{t('Este grupo aún no tiene sitios compartidos.')}</p>}
      {places.map(place => <article className="group-place" key={place.id}>
        <h3>{place.name}</h3><p className="muted small">{place.category === 'CUSTOM' ? place.categoryLabel : t(categories[place.category])} · {place.address || `${place.latitude.toFixed(5)}, ${place.longitude.toFixed(5)}`}</p>
        <div className="visit-summary"><div><strong>{place.ratings.overall?.toLocaleString(numericLocale(), { maximumFractionDigits: 1 }) ?? '—'}<small>/10</small></strong><span>{t('Media del grupo')}</span></div><div><strong>{place.ratings.visitCount}</strong><span>{t('valoraciones')}</span></div></div>
        <div className="rating-breakdown averages">{detailedRatings.map(({ dimension }) => <div key={dimension}><span>{t(ratingDimensions[dimension])}</span><strong>{place.ratings[dimension]?.toLocaleString(numericLocale(), { maximumFractionDigits: 1 }) ?? '—'}<small>/10</small></strong></div>)}</div>
        <button className="primary" disabled={busy} onClick={() => setReviewing(place.id)}><Plus size={16} />{t('Añadir mi valoración')}</button>
        {reviewing === place.id && <form className="visit-form" onSubmit={event => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          const input: ReviewInput = { visitedOn: String(data.get('date')), rating: Number(data.get('rating')),
            foodRating: data.get('foodRating') ? Number(data.get('foodRating')) : null,
            atmosphereRating: data.get('atmosphereRating') ? Number(data.get('atmosphereRating')) : null,
            serviceRating: data.get('serviceRating') ? Number(data.get('serviceRating')) : null,
            notes: String(data.get('notes')), wouldReturn: data.get('return') === 'on' }
          void run(async () => { await api(`/groups/${selected.id}/places/${place.id}/reviews`, 'POST', input); setReviewing(null); await refresh(selected.id) })
        }}>
          <RatingFields /><label>{t('Cuándo')}<input name="date" type="date" required max={today()} defaultValue={today()} /></label>
          <label>{t('Experiencia para el grupo')}<textarea name="notes" rows={3} maxLength={4000} /></label>
          <label className="checkbox"><input name="return" type="checkbox" defaultChecked />{t('Volvería a este sitio')}</label>
          <div className="form-actions"><button type="button" className="secondary" onClick={() => setReviewing(null)}>{t('Cancelar')}</button><button className="primary" disabled={busy}>{t('Guardar valoración')}</button></div>
        </form>}
        {place.reviews.map(review => reviewCard(review, review.senderId === user.id || selected.ownerId === user.id, true))}
      </article>)}
      <button className="text-button danger" disabled={busy} onClick={() => {
        const own = selected.ownerId === user.id
        if (!window.confirm(t(own ? '¿Eliminar el grupo y sus valoraciones? Tus visitas privadas se conservan.' : '¿Salir del grupo? Tus valoraciones compartidas permanecen hasta que las retires.'))) return
        void run(async () => { await api(`/groups/${selected.id}${own ? '' : '/membership'}`, 'DELETE'); await refresh(); setSelected(null); setPlaces([]) })
      }}>{t(selected.ownerId === user.id ? 'Eliminar grupo' : 'Salir del grupo')}</button>
    </> : <>
      <div className="section-title"><h3>{t('Mis grupos')}</h3><button className="small-button" onClick={() => setCreating(!creating)}><Plus size={16} />{t('Crear grupo')}</button></div>
      {creating && <form onSubmit={event => {
        event.preventDefault(); const data = new FormData(event.currentTarget)
        void run(async () => { const group = await api<ReviewGroup>('/groups', 'POST', { name: String(data.get('name')) }); setCreating(false); await refresh(group.id) })
      }}><label>{t('Nombre del grupo')}<input name="name" required maxLength={120} /></label><button className="primary" disabled={busy}>{t('Crear grupo')}</button></form>}
      <button className="text-button" onClick={() => setJoining(!joining)}>{t('Unirme con invitación')}</button>
      {joining && <form onSubmit={event => {
        event.preventDefault(); const data = new FormData(event.currentTarget)
        void run(async () => { const group = await api<ReviewGroup>('/groups/join', 'POST', { inviteCode: String(data.get('code')) }); await refresh(group.id); setJoining(false) })
      }}><label>{t('Código de invitación')}<input name="code" required maxLength={64} autoComplete="off" /></label><button className="primary" disabled={busy}>{t('Unirme al grupo')}</button></form>}
      {loading && <p className="muted">{t('Cargando…')}</p>}
      {groups.map(group => <button className="group-card" key={group.id} disabled={busy} onClick={() => void run(() => refresh(group.id))}><strong>{group.name}</strong><small>{t(group.memberCount === 1 ? '{{count}} miembro' : '{{count}} miembros', { count: group.memberCount })}</small></button>)}
      <h3>{t('Recibidas y enviadas')}</h3>
      <div className="segmented-tabs">{[['ALL', 'Todas'], ['RECEIVED', 'Recibidas'], ['SENT', 'Enviadas']].map(([value, label]) => <button className={feed === value ? 'active' : ''} key={value} onClick={() => setFeed(value)}>{t(label)}</button>)}</div>
      {!loading && !shared.length && <p className="muted">{t('Todavía no hay valoraciones compartidas.')}</p>}
      {shared.filter(review => feed === 'ALL' || (feed === 'SENT' ? review.senderId === user.id : review.recipientId === user.id)).map(review => reviewCard(review, review.senderId === user.id))}
    </>}</>}
  </section>
}
