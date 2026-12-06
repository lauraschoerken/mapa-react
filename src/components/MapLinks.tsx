import { useState } from 'react'
import { Copy, ExternalLink, Share2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { errorMessage } from '../api'

export default function MapLinks({ name, urls, list = false }: { name: string; urls: string[]; list?: boolean }) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')
  const [manual, setManual] = useState(false)
  const content = urls.join('\n')
  return <div className="map-links">
    {!list && urls.length > 1 && <p className="muted small">{t('Google Maps limita las paradas en móvil. Abre estos tramos en orden; no se omite ninguna parada.')}</p>}
    <div className="link-actions">{urls.map((url, index) => <a className="secondary" key={url} href={url} target="_blank" rel="noreferrer"><ExternalLink size={15} />{list ? t('Abrir lista pública') : urls.length > 1 ? t('Tramo {{number}} en Google Maps', { number: index + 1 }) : t('Abrir en Google Maps')}</a>)}
      <button className="secondary" onClick={async () => {
        setError(''); setCopied(false)
        if (!navigator.clipboard) { setManual(true); return }
        try { await navigator.clipboard.writeText(content); setCopied(true) } catch (error) { setError(errorMessage(error)); setManual(true) }
      }}><Copy size={15} />{t(copied ? 'Enlace copiado' : 'Copiar enlaces')}</button>
      {navigator.share && <button className="secondary" onClick={async () => {
        setError('')
        try { await navigator.share(urls.length === 1 ? { title: name, url: urls[0] } : { title: name, text: content }) }
        catch (error) { if (!(error instanceof DOMException && error.name === 'AbortError')) setError(errorMessage(error)) }
      }}><Share2 size={15} />{t('Enviar enlaces')}</button>}
    </div>
    <p className="muted small">{t(list ? 'Solo se comparten nombres, categorías, direcciones y puntos. Nunca notas privadas ni valoraciones.' : 'Los enlaces solo incluyen coordenadas y modo de ruta, nunca tus notas ni valoraciones.')}</p>
    {error && <div className="form-error" role="alert">{t(error)}</div>}
    {manual && <label>{t('Copia manualmente estos enlaces')}<textarea readOnly value={content} onFocus={event => event.currentTarget.select()} /></label>}
  </div>
}
