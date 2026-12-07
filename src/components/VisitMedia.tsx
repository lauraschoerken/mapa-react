import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { errorMessage } from '../api'
import type { Attachment } from '../models'

export function MediaPicker() {
  const { t } = useTranslation()
  const [files, setFiles] = useState<Record<string, File[]>>({ photos: [], receipts: [] })
  const [previews, setPreviews] = useState<{ name: string; url: string }[]>([])
  useEffect(() => {
    const items = Object.values(files).flat().filter(file => file.type.startsWith('image/')).map(file => ({ name: file.name, url: URL.createObjectURL(file) }))
    setPreviews(items)
    return () => items.forEach(item => URL.revokeObjectURL(item.url))
  }, [files])
  return <fieldset className="media-picker"><legend>{t('Fotos y facturas de esta visita')}</legend>
    <p className="muted small">{t('JPG y PNG; facturas también PDF. Hasta 8 MB por archivo y 12 por visita.')}</p>
    {(['photos', 'receipts'] as const).map(kind => <label key={kind}>{t(kind === 'photos' ? 'Fotos' : 'Facturas / cuentas')}
      <input name={kind} type="file" multiple accept={kind === 'photos' ? 'image/jpeg,image/png,.jpg,.jpeg,.png' : 'image/jpeg,image/png,application/pdf,.jpg,.jpeg,.png,.pdf'}
        onChange={event => {
          const chosen = Array.from(event.target.files ?? [])
          event.target.setCustomValidity(chosen.some(file => file.size === 0 || file.size > 8 * 1024 * 1024) ? t('Cada archivo debe ocupar entre 1 byte y 8 MB') : '')
          setFiles(current => ({ ...current, [kind]: chosen }))
        }} />
      {files[kind].map((file, index) => <small key={index}>{file.name}</small>)}
    </label>)}
    <div className="media-gallery">{previews.map((item, index) => <img key={index} src={item.url} alt={item.name} />)}</div>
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
export function MediaGallery({ attachments, onDelete }: { attachments: Attachment[]; onDelete?: (id: number) => Promise<void> }) {
  const { t } = useTranslation()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return <div>
    <div className="media-gallery">{attachments.map(file => <article key={file.id}>
      <a href={file.url} target="_blank" rel="noreferrer">
        {file.contentType.startsWith('image/') ? <img src={file.url} alt={file.name} loading="lazy" onError={() => setError(t('No se pudo cargar el adjunto'))} /> : <span className="pdf-preview">PDF</span>}
        <span>{file.name}</span>
      </a>
      <small>{t(file.kind === 'PHOTO' ? 'Foto' : 'Factura / cuenta')}</small>
      {onDelete && <button type="button" className="text-button danger" disabled={busy} onClick={async () => {
        if (!window.confirm(t('¿Eliminar este adjunto? Las copias compartidas se conservan.'))) return
        setBusy(true); setError('')
        try { await onDelete(file.id) } catch (error) { setError(errorMessage(error)) } finally { setBusy(false) }
      }}>{t('Eliminar')}</button>}
    </article>)}</div>
    {error && <p className="form-error" role="alert">{t(error)}</p>}
  </div>
}
