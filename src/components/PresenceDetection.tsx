import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api, errorMessage } from '../api'
import { nearbyPlace } from '../presence'
import type { Position } from '../presence'
import type { Checkin, Place, PresenceMode } from '../models'

export default function PresenceDetection({ places, mode, enabled, onRegistered }: {
  places: Place[]; mode: PresenceMode; enabled: boolean; onRegistered: () => Promise<void>
}) {
  const { t } = useTranslation()
  const [candidate, setCandidate] = useState<{ place: Place; position: Position } | null>(null)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [busy, setBusy] = useState(false)
  const [ignored, setIgnored] = useState<number[]>([])
  useEffect(() => {
    if (!enabled || mode === 'OFF') { setCandidate(null); return }
    if (!navigator.geolocation) { setError('Tu navegador no permite obtener la ubicación'); return }
    let active = true
    let previous: { id: number; since: number; last: number } | null = null
    let submitting = false
    const controller = new AbortController()
    const sample = (position: GeolocationPosition) => {
      if (!active) return
      if (document.hidden) { previous = null; setCandidate(null); return }
      const now = Date.now()
      const point: Position = { latitude: position.coords.latitude, longitude: position.coords.longitude, accuracy: position.coords.accuracy, timestamp: position.timestamp }
      const place = nearbyPlace(places, point, now)
      if (!place || ignored.includes(place.id)) { previous = null; setCandidate(null); return }
      if (previous?.id !== place.id || now - previous.last > 20000) previous = { id: place.id, since: now, last: now }
      previous.last = now
      if (now - previous.since < 60000) return
      if (mode === 'ASK') { setCandidate({ place, position: point }); return }
      if (submitting) return
      submitting = true
      void api<Checkin>(`/places/${place.id}/checkins`, 'POST', point, controller.signal).then(async () => {
        if (!active) return
        setIgnored(current => [...current, place.id]); setSuccess(t('Presencia registrada en {{name}}, sin valoración.', { name: place.name }))
        await onRegistered()
      }).catch(error => { if (active) { setError(errorMessage(error)); setIgnored(current => [...current, place.id]) } })
    }
    const failed = (error: GeolocationPositionError) => { if (active) { previous = null; setCandidate(null); setError(error.code === 1 ? 'Permiso de ubicación denegado. Puedes activarlo en tu navegador o elegir el punto en el mapa.' : 'No se pudo obtener tu ubicación. Puedes elegir un punto en el mapa.') } }
    const options = { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }
    const watch = navigator.geolocation.watchPosition(sample, failed, options)
    const timer = window.setInterval(() => navigator.geolocation.getCurrentPosition(sample, failed, options), 10000)
    return () => { active = false; controller.abort(); clearInterval(timer); navigator.geolocation.clearWatch(watch) }
  }, [places, mode, enabled, ignored, onRegistered, t])
  return <>{candidate && <div className="presence-card" role="status">
    <strong>{t('¿Estás en {{name}}?', { name: candidate.place.name })}</strong>
    <p className="muted small">{t('Se registra la hora, sin nota ni valoración. La detección es aproximada.')}</p>
    <div className="form-actions"><button className="secondary" disabled={busy} onClick={() => { setIgnored(current => [...current, candidate.place.id]); setCandidate(null) }}>{t('No estoy ahí')}</button>
      <button className="primary" disabled={busy} onClick={async () => {
        if (Date.now() - candidate.position.timestamp > 15000) { setError('La ubicación ha caducado. Espera una nueva lectura.'); return }
        setBusy(true); setError('')
        try {
          await api(`/places/${candidate.place.id}/checkins`, 'POST', candidate.position)
          setIgnored(current => [...current, candidate.place.id]); setCandidate(null); await onRegistered()
        } catch (error) { setError(errorMessage(error)) } finally { setBusy(false) }
      }}>{t('Sí, registrar presencia')}</button></div>
  </div>}
    {error && <div className="presence-card form-error" role="alert">{t(error)}<button className="text-button" onClick={() => setError('')}>{t('Cerrar')}</button></div>}
    {success && <div className="presence-card success-message" role="status">{success}<button className="text-button" onClick={() => setSuccess('')}>{t('Cerrar')}</button></div>}
  </>
}
