import { useEffect, useRef, useState } from 'react'
import { thumbnail } from '../thumbnail'
import { useTranslation } from 'react-i18next'
import { ChevronLeft, ChevronRight, FileText, ImagePlus, Receipt, Trash2, X } from 'lucide-react'
import { errorMessage } from '../api'
import type { Attachment } from '../models'

const MAX_FILE = 8 * 1024 * 1024
export const MAX_FILES = 40
const accepts = { photos: 'image/jpeg,image/png,.jpg,.jpeg,.png', receipts: 'image/jpeg,image/png,application/pdf,.jpg,.jpeg,.png,.pdf' }

function Preview({ file }: { file: File }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    if (!file.type.startsWith('image/')) return
    const next = URL.createObjectURL(file); setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [file])
  return url ? <img src={url} alt={file.name} /> : <span className="pdf-preview"><FileText size={22} />PDF</span>
}

export function MediaPicker({ existing = 0 }: { existing?: number }) {
  const { t } = useTranslation()
  const [files, setFiles] = useState<Record<'photos' | 'receipts', File[]>>({ photos: [], receipts: [] })
  const [warning, setWarning] = useState('')
  const hidden = { photos: useRef<HTMLInputElement>(null), receipts: useRef<HTMLInputElement>(null) }
  useEffect(() => {
    for (const kind of ['photos', 'receipts'] as const) {
      const input = hidden[kind].current
      if (!input || typeof DataTransfer === 'undefined') continue
      const transfer = new DataTransfer()
      files[kind].forEach(file => transfer.items.add(file))
      input.files = transfer.files
    }
  })
  const total = existing + files.photos.length + files.receipts.length
  function add(kind: 'photos' | 'receipts', chosen: File[]) {
    const valid = chosen.filter(file => file.size > 0 && file.size <= MAX_FILE)
    const room = Math.max(0, MAX_FILES - total)
    setWarning(valid.length < chosen.length ? t('Cada archivo debe ocupar entre 1 byte y 8 MB') : valid.length > room ? t('Máximo {{count}} archivos por visita', { count: MAX_FILES }) : '')
    setFiles(current => ({ ...current, [kind]: [...current[kind], ...valid.slice(0, room)] }))
  }
  return <fieldset className="media-picker"><legend>{t('Fotos y facturas de esta visita')}</legend>
    <p className="muted small">{t('Añade todas las que quieras, en varias tandas. JPG y PNG; facturas también PDF. Hasta 8 MB por archivo y 40 por visita.')}</p>
    {(['photos', 'receipts'] as const).map(kind => <div className="media-kind" key={kind}>
      <input ref={hidden[kind]} name={kind} type="file" multiple hidden tabIndex={-1} aria-hidden />
      <label className="media-add">{kind === 'photos' ? <ImagePlus size={18} /> : <Receipt size={18} />}
        {t(kind === 'photos' ? 'Añadir fotos' : 'Añadir facturas / cuentas')}
        <input type="file" multiple accept={accepts[kind]} disabled={total >= MAX_FILES} onChange={event => {
          add(kind, Array.from(event.target.files ?? [])); event.target.value = ''
        }} />
      </label>
      {!!files[kind].length && <div className="media-gallery pending">{files[kind].map((file, index) => <article key={`${file.name}-${index}`}>
        <Preview file={file} />
        <button type="button" className="media-remove" aria-label={t('Quitar {{name}}', { name: file.name })}
          onClick={() => setFiles(current => ({ ...current, [kind]: current[kind].filter((_, item) => item !== index) }))}><X size={14} /></button>
      </article>)}</div>}
    </div>)}
    {warning && <p className="form-error small" role="alert">{warning}</p>}
  </fieldset>
}
export function MediaConsent() {
  const { t } = useTranslation()
  return <div className="media-consent">
    <label className="checkbox"><input name="includePhotos" type="checkbox" />{t('Compartir también las fotos')}</label>
    <label className="checkbox"><input name="includeReceipts" type="checkbox" />{t('Compartir también las facturas')}</label>
    <p className="muted small">{t('Los archivos son privados salvo que marques estas opciones. Pueden contener datos personales y metadatos de ubicación.')}</p>
  </div>
}
export function PhotoLightbox({ photos, index, onClose }: { photos: { url: string; name?: string }[]; index: number; onClose: () => void }) {
  const { t } = useTranslation()
  const [current, setCurrent] = useState(index)
  const move = (step: number) => setCurrent(value => (value + step + photos.length) % photos.length)
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
      if (event.key === 'ArrowRight') setCurrent(value => (value + 1) % photos.length)
      if (event.key === 'ArrowLeft') setCurrent(value => (value - 1 + photos.length) % photos.length)
    }
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [photos.length, onClose])
  const photo = photos[current]
  if (!photo) return null
  return <div className="lightbox" role="dialog" aria-modal="true" aria-label={t('Fotos')} onClick={onClose}>
    <button type="button" className="icon-button lightbox-close" aria-label={t('Cerrar')} onClick={onClose}><X /></button>
    {photos.length > 1 && <button type="button" className="icon-button lightbox-prev" aria-label={t('Anterior')} onClick={event => { event.stopPropagation(); move(-1) }}><ChevronLeft /></button>}
    <img src={thumbnail(photo.url, 2560)} alt={photo.name ?? ''} onClick={event => event.stopPropagation()} />
    {photos.length > 1 && <button type="button" className="icon-button lightbox-next" aria-label={t('Siguiente')} onClick={event => { event.stopPropagation(); move(1) }}><ChevronRight /></button>}
    <span className="lightbox-count">{current + 1} / {photos.length}</span>
  </div>
}
export function PhotoStrip({ photos, limit }: { photos: { url: string; name?: string }[]; limit?: number }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState<number | null>(null)
  if (!photos.length) return null
  const shown = limit ? photos.slice(0, limit) : photos
  return <>
    <div className="photo-strip">{shown.map((photo, index) => <button type="button" key={`${photo.url}-${index}`} aria-label={t('Ver foto {{count}}', { count: index + 1 })} onClick={() => setOpen(index)}>
      <img src={thumbnail(photo.url, 320)} alt={photo.name ?? ''} loading="lazy" decoding="async" />
      {limit && index === shown.length - 1 && photos.length > limit && <span className="photo-more">+{photos.length - limit}</span>}
    </button>)}</div>
    {open !== null && <PhotoLightbox photos={photos} index={open} onClose={() => setOpen(null)} />}
  </>
}
export function MediaGallery({ attachments, onDelete }: { attachments: Attachment[]; onDelete?: (id: number) => Promise<void> }) {
  const { t } = useTranslation()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [open, setOpen] = useState<number | null>(null)
  const photos = attachments.filter(file => file.kind === 'PHOTO')
  const receipts = attachments.filter(file => file.kind === 'RECEIPT')
  async function remove(id: number) {
    if (!onDelete || !window.confirm(t('¿Eliminar este adjunto? Las copias compartidas se conservan.'))) return
    setBusy(true); setError('')
    try { await onDelete(id) } catch (error) { setError(errorMessage(error)) } finally { setBusy(false) }
  }
  if (!attachments.length) return null
  return <div className="media-block">
    {!!photos.length && <div className="media-gallery">{photos.map((file, index) => <article key={file.id}>
      <button type="button" className="media-open" aria-label={t('Ver foto {{count}}', { count: index + 1 })} onClick={() => setOpen(index)}>
        <img src={thumbnail(file.url, 480)} alt={file.name} loading="lazy" decoding="async" onError={() => setError(t('No se pudo cargar el adjunto'))} />
      </button>
      {onDelete && <button type="button" className="media-remove" disabled={busy} aria-label={t('Eliminar')} onClick={() => void remove(file.id)}><Trash2 size={13} /></button>}
    </article>)}</div>}
    {!!receipts.length && <details className="receipts"><summary><Receipt size={14} /> {t('Facturas / cuentas')} ({receipts.length})</summary>
      <ul>{receipts.map(file => <li key={file.id}><a href={file.url} target="_blank" rel="noreferrer">{file.name}</a>
        {onDelete && <button type="button" className="text-button danger" disabled={busy} onClick={() => void remove(file.id)}>{t('Eliminar')}</button>}</li>)}</ul>
    </details>}
    {open !== null && <PhotoLightbox photos={photos} index={open} onClose={() => setOpen(null)} />}
    {error && <p className="form-error" role="alert">{t(error)}</p>}
  </div>
}
