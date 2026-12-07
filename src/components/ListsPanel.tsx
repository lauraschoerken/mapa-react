import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, Plus, Trash2 } from 'lucide-react'
import { api, ApiError, errorMessage } from '../api'
import { categories, emptyAddress } from '../models'
import type { ListContents, ListSite, Place, PlaceList, ReviewGroup, SearchResult } from '../models'
import MapLinks from './MapLinks'
import ListIconPicker from './ListIconPicker'
import { iconSymbol } from '../listIcons'

export default function ListsPanel({ lists, places, onRefresh, onFocus }: {
  lists: PlaceList[]; places: Place[]; onRefresh: () => Promise<void>; onFocus: (result: SearchResult, ownedPlaceId?: number) => void
}) {
  const { t } = useTranslation()
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [contents, setContents] = useState<ListContents | null>(null)
  const [groups, setGroups] = useState<ReviewGroup[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const selected = lists.find(list => list.id === selectedId)
  useEffect(() => {
    if (selectedId === null) return
    const controller = new AbortController()
    let pending = false
    async function load(onlyVisible = false) {
      if (pending || (onlyVisible && document.hidden)) return
      pending = true
      try {
        const result = await api<ListContents>(`/lists/${selectedId}`, 'GET', undefined, controller.signal)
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
  }, [selectedId, lists])
  useEffect(() => {
    const controller = new AbortController()
    api<ReviewGroup[]>('/groups', 'GET', undefined, controller.signal).then(setGroups).catch(error => {
      if (!controller.signal.aborted) setError(errorMessage(error))
    })
    return () => controller.abort()
  }, [])
  async function run(action: () => Promise<void>) {
    setBusy(true); setError('')
    try { await action(); await onRefresh() } catch (error) { setError(errorMessage(error)) } finally { setBusy(false) }
  }
  return <section className="lists-panel">
    <h2>{t('Listas y etiquetas')}</h2>
    <p className="muted">{t('Un sitio puede estar en varias listas. Al compartirlas, los cambios se ven automáticamente.')}</p>
    {error && <p className="form-error" role="alert">{t(error)}</p>}
    {selected ? <>
      <button className="text-button" onClick={() => { setSelectedId(null); setContents(null) }}><ArrowLeft size={16} />{t('Todas las listas')}</button>
      <h3>{iconSymbol(contents?.icon ?? selected.icon)} {contents?.name ?? selected.name}</h3>
      {contents?.places.map(site => <article className="list-site" key={site.id}>
        <button className="search-result" onClick={() => onFocus({ name: site.name, category: site.category, address: site.address,
          latitude: site.latitude, longitude: site.longitude, addressParts: { ...emptyAddress, extra: site.address } }, selected.owned ? site.id : undefined)}>
          <span><strong>{site.name}</strong><small>{site.address}</small><small>{t(site.category === 'CUSTOM' ? site.categoryLabel : categories[site.category])}</small></span>
        </button>
        {selected.owned && <button className="icon-button" disabled={busy} aria-label={t('Quitar de la lista')} onClick={() => void run(() => api(`/lists/${selected.id}/places/${site.id}`, 'DELETE'))}><Trash2 size={16} /></button>}
      </article>)}
      {!contents?.places.length && <p className="muted">{t('Todavía no hay sitios en esta lista.')}</p>}
      {selected.owned && <>
        <label>{t('Añadir un sitio guardado')}<select value="" disabled={busy} onChange={event => {
          if (event.target.value) void run(() => api(`/lists/${selected.id}/places`, 'POST', { placeId: Number(event.target.value) }))
        }}><option value="">{t('Elige uno de tus lugares')}</option>{places.filter(place => !selected.placeIds.includes(place.id)).map(place => <option key={place.id} value={place.id}>{place.name}</option>)}</select></label>
        <form key={`rename-${selected.id}`} onSubmit={event => {
          event.preventDefault(); const data = new FormData(event.currentTarget)
          void run(() => api(`/lists/${selected.id}`, 'PUT', { name: String(data.get('name')), icon: String(data.get('icon')) }))
        }}><label>{t('Nombre de la lista')}<input name="name" required maxLength={120} defaultValue={selected.name} /></label><ListIconPicker initial={selected.icon} /><button className="secondary" disabled={busy}>{t('Guardar cambios')}</button></form>
        <section className="form-section"><h3>{t('Compartir toda la lista')}</h3>
          <p className="muted small">{t('Solo se comparten nombres, categorías, direcciones y puntos. Nunca notas privadas ni valoraciones.')}</p>
          <form key={`sharing-${selected.id}-${selected.publicToken}-${selected.emails.join(',')}-${selected.groupIds.join(',')}`} onSubmit={event => {
            event.preventDefault(); const data = new FormData(event.currentTarget)
            void run(() => api(`/lists/${selected.id}/sharing`, 'PUT', {
              publicEnabled: data.get('public') === 'on',
              emails: String(data.get('emails')).split(/[,;\n]/).map(email => email.trim()).filter(Boolean),
              groupIds: data.getAll('groups').map(Number),
            }))
          }}>
            <fieldset disabled={busy} className="editor-fields">
              <label>{t('Usuarios registrados (correos separados por comas)')}<textarea name="emails" rows={2} defaultValue={selected.emails.join(', ')} /></label>
              <fieldset className="list-picker"><legend>{t('Grupos privados')}</legend>{groups.map(group => <label className="checkbox" key={group.id}><input type="checkbox" name="groups" value={group.id} defaultChecked={selected.groupIds.includes(group.id)} />{group.name}</label>)}</fieldset>
              <label className="checkbox"><input name="public" type="checkbox" defaultChecked={selected.publicToken !== null} />{t('Enlace público: cualquiera que lo tenga puede ver la lista')}</label>
              <p className="muted small">{t('Desactivar el enlace lo revoca. Volver a activarlo genera otro enlace.')}</p>
              <button className="primary" disabled={busy}>{t('Guardar acceso')}</button>
            </fieldset>
          </form>
          {selected.publicToken && <MapLinks list name={selected.name} urls={[`${window.location.origin}/?list=${encodeURIComponent(selected.publicToken)}`]} />}
        </section>
        <button className="text-button danger" disabled={busy} onClick={() => {
          if (window.confirm(t('¿Eliminar la lista? Los sitios se conservan.'))) void run(async () => { await api(`/lists/${selected.id}`, 'DELETE'); setSelectedId(null) })
        }}>{t('Eliminar lista')}</button>
      </>}
    </> : <>
      <form onSubmit={event => {
        event.preventDefault(); const form = event.currentTarget; const data = new FormData(form)
        void run(async () => { await api('/lists', 'POST', { name: String(data.get('name')), icon: String(data.get('icon')) }); form.reset() })
      }}><label>{t('Nueva lista')}<input name="name" required maxLength={120} placeholder={t('No volver, tiendas, sitios JP…')} /></label><ListIconPicker /><button className="primary" disabled={busy}><Plus size={16} />{t('Crear lista')}</button></form>
      {lists.map(list => <button className="group-card" key={list.id} onClick={() => { setContents(null); setSelectedId(list.id) }}><strong>{iconSymbol(list.icon)} {list.name}</strong><small>{list.placeIds.length} · {t(list.owned ? 'Mi lista' : 'Compartida conmigo')}</small></button>)}
    </>}
  </section>
}

export function PublicList({ token }: { token: string }) {
  const { t } = useTranslation()
  const [contents, setContents] = useState<ListContents | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    let pending = false
    async function load(onlyVisible = false) {
      if (pending || (onlyVisible && document.hidden)) return
      pending = true
      try {
        const result = await api<ListContents>(`/public/lists/${encodeURIComponent(token)}`, 'GET', undefined, controller.signal)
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
  }, [token])
  return <main className="public-list"><a href="/">{t('Ir a mi mapa')}</a><h1>{iconSymbol(contents?.icon)} {contents?.name ?? t('Lista compartida')}</h1>
    <p className="muted">{t('La lista se actualiza cada 15 segundos mientras está abierta y visible.')}</p>
    {error && <p role="alert" className="form-error">{t(error)}</p>}
    {contents?.places.map((site: ListSite) => <article className="group-card" key={site.id}><h2>{site.name}</h2><p>{site.address}</p><MapLinks name={site.name} urls={[`https://www.google.com/maps/search/?api=1&query=${site.latitude},${site.longitude}`]} /></article>)}
  </main>
}
