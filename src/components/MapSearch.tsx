import { useEffect, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { api, errorMessage } from '../api'
import type { Point, SearchResult } from '../models'
import { parseGoogleLink } from '../mapExchange'

export default function MapSearch({ onResults, near }: { onResults: (results: SearchResult[]) => void; near: Point | null }) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])
  return <div className="global-search"><form onSubmit={async event => {
    event.preventDefault(); pending.current?.abort(); setError('')
    const controller = new AbortController(); pending.current = controller; setBusy(true)
    try {
      const bias = near ? `&latitude=${near.latitude}&longitude=${near.longitude}` : ''
      let results: SearchResult[]
      if (/^https?:\/\//i.test(query.trim())) {
        const expanded = await api<{ url: string }>('/map-links/expand', 'POST', { url: query.trim() }, controller.signal)
        const linked = parseGoogleLink(expanded.url)
        if (linked.routes.length) throw new Error('Para importar una ruta completa, usa Compartir → Mapas y archivos. Aquí puedes buscar enlaces de lugares.')
        const item = linked.places[0]
        results = item.resolved ? [item.place]
          : await api<SearchResult[]>(`/search?q=${encodeURIComponent(item.query)}${bias}`, 'GET', undefined, controller.signal)
      } else {
        results = await api<SearchResult[]>(`/search?q=${encodeURIComponent(query.trim())}${bias}`, 'GET', undefined, controller.signal)
      }
      if (!controller.signal.aborted) onResults(results)
    } catch (error) { if (!controller.signal.aborted) setError(errorMessage(error)) }
    finally { if (!controller.signal.aborted) setBusy(false) }
  }}><label htmlFor="map-search">{t('Buscar en el mapa')}</label><div className="search-box"><Search size={18} /><input id="map-search" value={query} maxLength={4096} placeholder={t('Madrid, un restaurante, una dirección…')} onChange={event => {
    pending.current?.abort(); setBusy(false); setQuery(event.target.value); setError('')
  }} /><button type="submit" disabled={busy || query.trim().length < 3} aria-label={t('Buscar en el mapa')}>{busy ? '…' : <Search size={17} />}</button></div></form>
    <p className="search-hint">{t('Pulsa Buscar o Intro para ir al lugar. También puedes pegar un enlace de Google Maps.')}</p>
    {near && <p className="search-hint">{t('Primero los resultados cercanos a la zona del mapa; después los de fuera.')}</p>}
    {error && <div className="form-error" role="alert">{t(error)}</div>}
  </div>
}
