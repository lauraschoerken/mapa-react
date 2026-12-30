import { useEffect, useRef, useState } from 'react'
import { thumbnail } from '../thumbnail'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, CalendarDays, Heart, Pencil, Plus, Repeat2, Share2, Trash2, Users } from 'lucide-react'
import { api, errorMessage } from '../api'
import { categories, detailedRatings, ratingDimensions, today } from '../models'
import type { Checkin, Place, Visit, VisitInput } from '../models'
import { formatVisitDate, numericLocale } from '../i18n'
import RatingFields from './RatingFields'
import ShareVisit from './ShareVisit'
import MapLinks from './MapLinks'
import { googlePlaceUrl } from '../mapExchange'
import { MediaGallery, MediaPicker, PhotoLightbox, PhotoStrip } from './VisitMedia'
import { attachmentData } from '../visitMedia'

export default function PlaceDetail({ place, checkins, reviewRequested, onClose, onEdit, onDelete, onAdd, onChange, onGroups }: {
  place: Place; onClose: () => void; onEdit: () => void
  onDelete: () => void; onChange: () => Promise<void>
  onAdd: () => void
  reviewRequested: boolean
  onGroups: () => void
  checkins: Checkin[]
}) {
  const { t } = useTranslation()
  const [visits, setVisits] = useState<Visit[]>([])
  const [editing, setEditing] = useState<Partial<Visit> | null>(reviewRequested ? {} : null)
  const [sharing, setSharing] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [deleting, setDeleting] = useState<number | null>(null)
  const visitForm = useRef<HTMLFormElement>(null)
  useEffect(() => { if (editing) visitForm.current?.querySelector<HTMLInputElement>('input[name="rating"]')?.focus() }, [editing])
  useEffect(() => {
    let active = true
    api<Visit[]>(`/places/${place.id}/visits`).then(data => { if (active) { setVisits(data); setLoading(false) } })
      .catch(error => { if (active) { setError(errorMessage(error)); setLoading(false) } })
    return () => { active = false }
  }, [place.id])
  const average = visits.length ? (visits.reduce((sum, visit) => sum + visit.rating, 0) / visits.length).toLocaleString(numericLocale(), { maximumFractionDigits: 1 }) : null
  function openVisit(visit: Partial<Visit>) { setEditing(visit); setSharing(null); setError('') }
  const label = place.category === 'CUSTOM' ? place.customCategoryName : t(categories[place.category])
  const allPhotos = visits.flatMap(visit => (visit.attachments ?? []).filter(file => file.kind === 'PHOTO'))
  const coverPhotos = allPhotos.length ? allPhotos : (place.photos ?? []).map(url => ({ url, name: place.name }))
  const [viewer, setViewer] = useState<number | null>(null)
  return <section className="detail floating-panel">
    <div className="detail-top"><button className="text-button" onClick={onClose}><ArrowLeft size={17} /> {t('Mis lugares')}</button><div><button className="small-button add-place" onClick={onAdd} aria-label={t('Añadir otro lugar')} title={t('Añadir otro lugar')}><Plus size={18} /></button><button className="icon-button" onClick={onEdit} aria-label={t('Editar lugar')}><Pencil size={17} /></button><button className="icon-button danger" onClick={onDelete} aria-label={t('Eliminar lugar')}><Trash2 size={17} /></button></div></div>
    {coverPhotos.length ? <button type="button" className="place-cover photo-cover" onClick={() => setViewer(0)} aria-label={t('Ver fotos')}>
      <img src={thumbnail(coverPhotos[0].url, 1280)} alt={place.name} decoding="async" />
      <span>{label}</span>
      {coverPhotos.length > 1 && <span className="cover-count">{t('{{count}} fotos', { count: coverPhotos.length })}</span>}
    </button> : <div className={`place-cover category-${place.category.toLowerCase()}`}><span>{label}</span><div className="cover-symbol">{place.category === 'NATURE' ? '♧' : place.category === 'CAFE' ? '☕' : '⌖'}</div><span className="cover-caption">{t('UN LUGAR, MUCHAS HISTORIAS')}</span></div>}
    {viewer !== null && <PhotoLightbox photos={coverPhotos} index={viewer} onClose={() => setViewer(null)} />}
    {coverPhotos.length > 1 && <div className="detail-photos"><PhotoStrip photos={coverPhotos} limit={6} /></div>}
    <div className="detail-content">
      <div className="tags"><span className={`tag ${place.status === 'VISITED' ? 'green' : 'orange'}`}>{t(place.status === 'VISITED' ? 'Ya he ido' : 'Quiero ir')}</span>{place.favorite && <span className="tag"><Heart size={12} /> {t('Favorito')}</span>}{place.recurrent && <span className="tag"><Repeat2 size={12} /> {t('Recurrente')}</span>}</div>
      <h2>{place.name}</h2><p className="muted">{place.address || `${place.latitude.toFixed(5)}, ${place.longitude.toFixed(5)}`}</p>
      <details className="exchange-help"><summary>{t('Enviar o abrir este sitio')}</summary><MapLinks name={place.name} urls={[googlePlaceUrl(place)]} /></details>
      {!editing && <button className="primary rate-place" disabled={place.ratings == null} onClick={() => openVisit({})}><Plus size={16} />{t('Valorar este lugar')}</button>}
      {place.notes && <p className="personal-note">{place.notes}</p>}
      <div className="visit-summary"><div><strong>{average ?? '—'}<small>/10</small></strong><span>{t('Tu valoración media')}</span></div><div><strong>{visits.length}</strong><span>{t(visits.length === 1 ? 'recuerdo guardado' : 'recuerdos guardados')}</span></div></div>
      <div className="rating-breakdown averages">{detailedRatings.map(({ dimension }) => <div key={dimension}><span>{t(ratingDimensions[dimension])}</span><strong>{place.ratings?.[dimension]?.toLocaleString(numericLocale(), { maximumFractionDigits: 1 }) ?? '—'}<small>/10</small></strong></div>)}</div>
      <div className="section-title"><h3>{t('Mi diario de visitas')}</h3><button className="small-button" disabled={place.ratings == null} onClick={() => openVisit({})}><Plus size={15} /> {t('Valorar visita')}</button></div>
      {checkins.length > 0 && <details className="exchange-help"><summary>{t('Presencias registradas (sin valoración)')}</summary>{checkins.map(checkin => <p className="muted small" key={checkin.id}>{new Date(checkin.checkedAt).toLocaleString(numericLocale())}</p>)}</details>}
      {error && <div role="alert" className="form-error">{t(error)}</div>}
      {editing && <form ref={visitForm} key={editing.id ?? 'new'} className="visit-form" onSubmit={async event => {
        event.preventDefault(); setBusy(true); setError('')
        const data = new FormData(event.currentTarget)
        const input: VisitInput = {
          visitedOn: String(data.get('date')), rating: Number(data.get('rating')),
          foodRating: data.get('foodRating') ? Number(data.get('foodRating')) : null,
          atmosphereRating: data.get('atmosphereRating') ? Number(data.get('atmosphereRating')) : null,
          serviceRating: data.get('serviceRating') ? Number(data.get('serviceRating')) : null,
          companions: String(data.get('companions')), notes: String(data.get('notes')), cost: data.get('cost') ? Number(data.get('cost')) : null, wouldReturn: data.get('return') === 'on',
        }
        try {
          await api(`/places/${place.id}/visits${editing.id ? `/${editing.id}` : ''}`, editing.id ? 'PUT' : 'POST', attachmentData('visit', input, data) ?? input)
          setVisits(await api<Visit[]>(`/places/${place.id}/visits`)); setEditing(null); await onChange()
        } catch (error) { setError(errorMessage(error)) } finally { setBusy(false) }
      }}>
        <h4>{t(editing.id ? 'Editar recuerdo' : '¿Qué tal fue?')}</h4>
        <fieldset className="editor-fields" disabled={busy}>
        <RatingFields initial={editing} />
        <div className="form-row"><label>{t('Cuándo')}<input name="date" type="date" required max={today()} defaultValue={editing.visitedOn ?? today()} /></label><label>{t('Gasto (€)')}<input name="cost" type="number" min={0} max={99999999.99} step="0.01" defaultValue={editing.cost ?? ''} placeholder={t('Opcional')} /></label></div>
        <label>{t('Con quién')}<input name="companions" maxLength={250} defaultValue={editing.companions} placeholder={t('Con amigos, con Ana, a solas…')} /></label>
        <label>{t('Tu experiencia')}<textarea name="notes" maxLength={4000} rows={3} defaultValue={editing.notes} placeholder={t('La comida, el trato, el ambiente. Sin filtros.')} /></label>
        <MediaPicker existing={editing.attachments?.length ?? 0} />
        {!!editing.attachments?.length && <p className="muted small">{t('Los adjuntos existentes se conservan. Puedes eliminarlos desde la visita.')}</p>}
        <label className="checkbox"><input name="return" type="checkbox" defaultChecked={editing.wouldReturn ?? true} /> {t('Volvería a este sitio')}</label>
        <div className="form-actions"><button type="button" className="secondary" onClick={() => setEditing(null)} disabled={busy}>{t('Cancelar')}</button><button className="primary" disabled={busy || place.ratings == null}>{t(busy ? 'Guardando…' : 'Guardar recuerdo')}</button></div>
        </fieldset>
      </form>}
      {loading ? <p className="muted">{t('Cargando recuerdos…')}</p> : !visits.length && !editing ? <div className="empty-mini"><CalendarDays /><h4>{t('Aún no hay recuerdos aquí')}</h4><p>{t('Cuando vayas, apunta lo que no quieres olvidar.')}</p></div> : visits.map(visit => <article className="visit-card" key={visit.id}>
        <div className="visit-card-header"><span className={`rating-badge ${visit.rating < 5 ? 'low' : ''}`}>{visit.rating}<small>/10</small></span><div><strong>{formatVisitDate(visit.visitedOn)}</strong><span>{t(visit.wouldReturn ? 'Sí volvería' : 'No repetiría')}{visit.cost !== null && ` · ${visit.cost.toLocaleString(numericLocale(), { minimumFractionDigits: 2 })} €`}</span></div><button className="icon-button" disabled={place.ratings == null} aria-label={t('Editar visita')} onClick={() => openVisit(visit)}><Pencil size={14} /></button></div>
        {detailedRatings.some(({ field }) => visit[field] != null) && <div className="rating-breakdown">{detailedRatings.map(({ field, dimension }) => <div key={field}><span>{t(ratingDimensions[dimension])}</span><strong>{visit[field] ?? '—'}<small>/10</small></strong></div>)}</div>}
        {visit.companions && <p className="companions"><Users size={14} />{visit.companions}</p>}{visit.notes && <p className="visit-notes">{visit.notes}</p>}
        <MediaGallery attachments={visit.attachments ?? []} onDelete={async id => {
          await api(`/places/${place.id}/visits/${visit.id}/attachments/${id}`, 'DELETE')
          setVisits(await api<Visit[]>(`/places/${place.id}/visits`))
        }} />
        <button className="text-button" onClick={() => setSharing(visit.id)}><Share2 size={14} />{t('Compartir esta visita')}</button>
        {sharing === visit.id && <ShareVisit placeId={place.id} visitId={visit.id} onClose={() => setSharing(null)} onGroups={onGroups} />}
        {deleting === visit.id ? <div className="inline-confirm">{t('¿Eliminar este recuerdo?')}<button className="text-button danger" disabled={busy} onClick={async () => {
          setBusy(true); setError('')
          try { await api(`/places/${place.id}/visits/${visit.id}`, 'DELETE'); setVisits(visits.filter(item => item.id !== visit.id)); setDeleting(null); await onChange() }
          catch (error) { setError(errorMessage(error)) } finally { setBusy(false) }
        }}>{t('Eliminar')}</button><button className="text-button" onClick={() => setDeleting(null)}>{t('Cancelar')}</button></div> : <button className="text-button delete-visit" onClick={() => setDeleting(visit.id)}>{t('Eliminar visita')}</button>}
      </article>)}
    </div>
  </section>
}
