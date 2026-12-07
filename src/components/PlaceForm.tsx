import { MapPin, Save, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { categories, categoryValue, emptyAddress, formatAddress, isCategory } from '../models'
import type { AddressParts, Category, CustomCategory, GroupSelection, Place, PlaceEntry, PlaceInput, PlaceList, Point, ReverseResult, VisitInput } from '../models'
import { today } from '../models'
import { api, errorMessage } from '../api'
import RatingFields from './RatingFields'
import GroupPicker from './GroupPicker'
import ListIconPicker from './ListIconPicker'
import { iconSymbol } from '../listIcons'
import { MediaConsent, MediaPicker } from './VisitMedia'
import { attachmentData } from '../visitMedia'

export default function PlaceForm({ initial, point, lookupPoint, customCategories, lists, onListsChange, enabled, pickingPoint, onChoosePoint, onClose, onSave }: {
  initial: Partial<PlaceInput> & { id?: number }
  point: Point | null
  lookupPoint: Point | null
  onClose: () => void
  customCategories: CustomCategory[]
  lists: PlaceList[]
  onListsChange: () => Promise<void>
  enabled: boolean
  pickingPoint: boolean
  onChoosePoint: () => void
  onSave: (input: PlaceEntry, id?: number, media?: FormData) => Promise<Place>
}) {
  const { t } = useTranslation()
  const [busy, setBusy] = useState(false)
  const active = useRef(true)
  useEffect(() => { active.current = true; return () => { active.current = false } }, [])
  const [error, setError] = useState('')
  const [name, setName] = useState(initial.name ?? '')
  const [parts, setParts] = useState<AddressParts>(initial.addressParts ?? { ...emptyAddress, extra: initial.address ?? '' })
  const [category, setCategory] = useState<Category>(initial.category ?? 'BAR')
  const [customCategoryId, setCustomCategoryId] = useState<number | null>(initial.customCategoryId ?? null)
  const [detected, setDetected] = useState<ReverseResult | null>(null)
  const [resolving, setResolving] = useState(false)
  const [lookupError, setLookupError] = useState('')
  const [retry, setRetry] = useState(0)
  const [withReview, setWithReview] = useState(false)
  const [group, setGroup] = useState<GroupSelection>({ groupId: null, targetId: null, ready: true })
  const [includeNotes, setIncludeNotes] = useState(false)
  const [chosenLists, setChosenLists] = useState<number[]>(lists.filter(list => list.owned && initial.id !== undefined && list.placeIds.includes(initial.id)).map(list => list.id))
  const manual = useRef({ name: !!initial.name && initial.name !== t('Punto elegido en el mapa') && !/^-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?$/.test(initial.name), category: !!initial.category && initial.category !== 'OTHER', parts: new Set<keyof AddressParts>(
    (['street', 'number', 'district', 'city', 'region', 'postalCode', 'country', 'extra'] as const).filter(key => !!(initial.addressParts?.[key] || (key === 'extra' && initial.address)))
  ) })
  useEffect(() => {
    if (!lookupPoint || !enabled) return
    const controller = new AbortController()
    setResolving(true); setDetected(null); setLookupError('')
    const timer = setTimeout(async () => {
      try {
        const result = await api<ReverseResult>('/reverse', 'POST', lookupPoint, controller.signal)
        if (controller.signal.aborted) return
        setDetected(result)
        if (!manual.current.name) setName(result.name)
        setParts(current => {
          const next = { ...current }
          for (const key of ['street', 'number', 'district', 'city', 'region', 'postalCode', 'country', 'extra'] as const) {
            if (!manual.current.parts.has(key)) next[key] = result.addressParts[key]
          }
          return next
        })
        if (!manual.current.category) setCategory(result.category)
      } catch (error) {
        if (!controller.signal.aborted) setLookupError(errorMessage(error))
      } finally { if (!controller.signal.aborted) setResolving(false) }
    }, 1200)
    return () => { clearTimeout(timer); controller.abort() }
  }, [lookupPoint, retry, enabled])
  return <section className={`editor floating-panel ${pickingPoint ? 'choosing-point' : ''}`}>
    <header className="panel-header"><div><span className="eyebrow">{t('UN PUNTO EN TU HISTORIA')}</span><h2>{t(initial.id ? 'Editar lugar' : 'Guardar un lugar')}</h2></div><button className="icon-button" disabled={busy} aria-label={t('Cerrar')} onClick={onClose}><X /></button></header>
    <p className="muted small">{t('Sitio, valoración opcional y grupo: todo se guarda aquí, una sola vez.')}</p>
    <form onSubmit={async event => {
      event.preventDefault()
      if (!enabled) { setError('Reinicia el backend para activar estas mejoras. Tus datos se conservan.'); return }
      setBusy(true); setError('')
      const data = new FormData(event.currentTarget)
      try {
        const visit: VisitInput | null = withReview ? {
          visitedOn: String(data.get('date')), rating: Number(data.get('rating')),
          foodRating: data.get('foodRating') ? Number(data.get('foodRating')) : null,
          atmosphereRating: data.get('atmosphereRating') ? Number(data.get('atmosphereRating')) : null,
          serviceRating: data.get('serviceRating') ? Number(data.get('serviceRating')) : null,
          companions: String(data.get('companions')), notes: String(data.get('experience')),
          cost: data.get('cost') ? Number(data.get('cost')) : null, wouldReturn: data.get('return') === 'on',
        } : null
        const input: PlaceEntry = { place: {
          name, category, customCategoryId: category === 'CUSTOM' ? customCategoryId : null,
          address: formatAddress(parts), addressParts: parts, latitude: Number(data.get('latitude')), longitude: Number(data.get('longitude')),
          status: String(data.get('status')) as PlaceInput['status'], notes: String(data.get('notes')),
          favorite: data.get('favorite') === 'on', recurrent: data.get('recurrent') === 'on',
        }, visit, groupId: group.groupId, groupPlaceId: group.targetId, includeNotes, listIds: data.getAll('listIds').map(Number),
          includePhotos: data.get('includePhotos') === 'on', includeReceipts: data.get('includeReceipts') === 'on' }
        await onSave(input, initial.id, attachmentData('entry', input, data))
        if (active.current) onClose()
      } catch (error) { if (active.current) setError(errorMessage(error)) }
      finally { if (active.current) setBusy(false) }
    }}>
      <fieldset className="editor-fields" disabled={busy}>
      <label>{t('Nombre del lugar')}<input name="name" value={name} onChange={event => { manual.current.name = true; setName(event.target.value) }} required maxLength={120} placeholder={t('Ese bar, ese parque, ese rincón…')} /></label>
      <div className="form-row"><label>{t('Categoría')}<select name="category" value={categoryValue({ category, customCategoryId })} onChange={event => {
        const value = event.target.value
        manual.current.category = true
        if (isCategory(value)) { setCategory(value); setCustomCategoryId(null) }
        else { const custom = customCategories.find(item => `CUSTOM:${item.id}` === value); if (custom) { setCategory('CUSTOM'); setCustomCategoryId(custom.id) } else { setError('Elige una categoría personalizada') } }
      }}>{Object.entries(categories).filter(([value]) => value !== 'CUSTOM').map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}{customCategories.map(item => <option key={item.id} value={`CUSTOM:${item.id}`}>{item.name}</option>)}</select></label><label>{t('En mi mapa')}<select name="status" defaultValue={initial.status ?? 'WANT_TO_GO'}><option value="WANT_TO_GO">{t('Quiero ir')}</option><option value="VISITED">{t('Ya he ido')}</option></select></label></div>
      <fieldset className="address-fields"><legend>{t('Dirección separada')}</legend>
        {([
          ['street', 'Calle', 150], ['number', 'Número', 30], ['district', 'Barrio / zona', 100], ['city', 'Ciudad / municipio', 100],
          ['postalCode', 'Código postal', 20], ['region', 'Provincia / región', 100], ['country', 'País', 100],
        ] as const).map(([key, label, max]) => <label key={key}>{t(label)}<input name={key} value={parts[key]} maxLength={max} onChange={event => { manual.current.parts.add(key); setParts(current => ({ ...current, [key]: event.target.value })) }} /></label>)}
      </fieldset>
      <details className="address-extra" open={parts.extra ? true : undefined}><summary>{t('Referencia adicional / dirección anterior')}</summary><label>{t('Información adicional')}<textarea name="addressExtra" rows={2} value={parts.extra} maxLength={500} onChange={event => { manual.current.parts.add('extra'); setParts(current => ({ ...current, extra: event.target.value })) }} /></label><p className="muted small">{t('Las direcciones antiguas se conservan aquí; puedes separarlas manualmente.')}</p></details>
      <div className="coordinate-hint"><MapPin size={16} /> {t('Puedes hacer clic en el mapa para ajustar el punto.')}</div>
      <button type="button" className="secondary choose-point" onClick={onChoosePoint}><MapPin size={16} />{t('Elegir punto en el mapa')}</button>
      {resolving && <p className="muted" role="status">{t('Buscando qué hay en este punto…')}</p>}
      {lookupError && <div className="form-error" role="alert">{t(lookupError)} <button type="button" className="text-button" onClick={() => setRetry(current => current + 1)}>{t('Reintentar')}</button></div>}
      {detected && <div className="reverse-result"><span className="eyebrow">{t('Lugar cercano detectado')}</span><strong>{detected.name}</strong><p>{detected.address}</p><small>{t('Categoría')}: {t(categories[detected.category])}. {t('Identificación aproximada de OpenStreetMap. Revisa los datos.')}</small><button type="button" className="text-button" onClick={() => { setName(detected.name); setParts(detected.addressParts); setCategory(detected.category); setCustomCategoryId(null); manual.current = { name: false, category: false, parts: new Set() } }}>{t('Usar estos datos')}</button></div>}
      <div className="form-row" key={`${point?.latitude}-${point?.longitude}`}><label>{t('Latitud')}<input name="latitude" type="number" step="any" min="-90" max="90" required defaultValue={point?.latitude ?? initial.latitude} /></label><label>{t('Longitud')}<input name="longitude" type="number" step="any" min="-180" max="180" required defaultValue={point?.longitude ?? initial.longitude} /></label></div>
      <label>{t('Una nota para ti')}<textarea name="notes" rows={3} maxLength={4000} defaultValue={initial.notes} placeholder={t('Por qué lo guardas, qué quieres probar…')} /></label>
      <div className="check-row"><label><input name="favorite" type="checkbox" defaultChecked={initial.favorite} /> {t('Favorito')}</label><label><input name="recurrent" type="checkbox" defaultChecked={initial.recurrent} /> {t('Sitio recurrente')}</label></div>
      <fieldset className="list-picker"><legend>{t('Listas y etiquetas')}</legend>
        {lists.filter(list => list.owned).map(list => <label className="checkbox" key={list.id}><input type="checkbox" name="listIds" value={list.id} checked={chosenLists.includes(list.id)} onChange={event => setChosenLists(current => event.target.checked ? [...current, list.id] : current.filter(id => id !== list.id))        } />{iconSymbol(list.icon)} {list.name}</label>)}
        <label>{t('Nueva lista')}<input name="newList" maxLength={120} /></label>
        <ListIconPicker />
        <button className="secondary" type="button" onClick={async event => {
          const form = event.currentTarget.form
          const input = form?.elements.namedItem('newList')
          if (!form || !(input instanceof HTMLInputElement) || !input.value.trim()) { setError('Revisa el nombre de la lista'); return }
          setBusy(true); setError('')
          try { const id = await api<number>('/lists', 'POST', { name: input.value.trim(),           icon: String(new FormData(form).get('icon')) }); await onListsChange(); setChosenLists(current => current.includes(id) ? current : [...current, id]); input.value = '' }
          catch (error) { setError(errorMessage(error)) } finally { setBusy(false) }
        }}>{t('Crear lista')}</button>
      </fieldset>
      <section className="form-section">
        <label className="checkbox"><input type="checkbox" checked={withReview} onChange={event => setWithReview(event.target.checked)} />{t('Añadir una valoración ahora')}</label>
        {withReview && <>
          <RatingFields />
          <div className="form-row"><label>{t('Cuándo')}<input name="date" type="date" required max={today()} defaultValue={today()} /></label><label>{t('Gasto (€)')}<input name="cost" type="number" min={0} max={99999999.99} step="0.01" placeholder={t('Opcional')} /></label></div>
          <label>{t('Con quién')}<input name="companions" maxLength={250} /></label>
          <label>{t('Tu experiencia')}<textarea name="experience" rows={3} maxLength={4000} /></label>
          <MediaPicker />
          <label className="checkbox"><input name="return" type="checkbox" defaultChecked />{t('Volvería a este sitio')}</label>
          <p className="muted small">{t('Al guardar una valoración, el sitio pasa a visitado.')}</p>
        </>}
      </section>
      <section className="form-section"><h3>{t('Añadir también a un grupo')}</h3><GroupPicker value={group} onChange={setGroup} />
        {group.groupId !== null && <>
          {withReview && <label className="checkbox"><input type="checkbox" checked={includeNotes} onChange={event => setIncludeNotes(event.target.checked)} />{t('Incluir el texto de mi experiencia')}</label>}
          {withReview && <MediaConsent />}
          <p className="muted small">{t(withReview ? 'El grupo verá el sitio y la valoración. Compañía, gasto y notas privadas nunca se comparten.' : 'El grupo verá nombre, categoría, dirección y coordenadas. No se crea ninguna valoración.')}</p>
          <p className="muted small">{t('Retirar tu valoración no elimina la ficha colectiva del sitio. El creador puede eliminar el grupo completo.')}</p>
        </>}
      </section>
      </fieldset>
      {error && <div className="form-error" role="alert">{t(error)}</div>}
      <div className="form-actions editor-actions"><button type="button" className="secondary" disabled={busy} onClick={onClose}>{t('Cancelar')}</button><button className="primary" disabled={!enabled || busy || resolving || !group.ready}><Save size={17} />{t(busy ? 'Guardando…' : 'Guardar sitio')}</button></div>
    </form>
  </section>
}
