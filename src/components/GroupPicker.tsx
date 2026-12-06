import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api, errorMessage } from '../api'
import type { GroupPlace, GroupSelection, ReviewGroup } from '../models'

export default function GroupPicker({ value, onChange, required = false }: {
  value: GroupSelection; onChange: (value: GroupSelection) => void; required?: boolean
}) {
  const { t } = useTranslation()
  const [groups, setGroups] = useState<ReviewGroup[]>([])
  const [places, setPlaces] = useState<GroupPlace[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true); setError('')
    api<ReviewGroup[]>('/groups', 'GET', undefined, controller.signal)
      .then(data => { if (!controller.signal.aborted) setGroups(data) })
      .catch(error => { if (!controller.signal.aborted) setError(errorMessage(error)) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [retry])
  const groupId = value.groupId
  useEffect(() => {
    if (groupId === null) return
    const controller = new AbortController()
    setError(''); setPlaces([])
    api<GroupPlace[]>(`/groups/${groupId}/places`, 'GET', undefined, controller.signal)
      .then(data => { if (!controller.signal.aborted) { setPlaces(data); onChange({ groupId, targetId: null, ready: true }) } })
      .catch(error => { if (!controller.signal.aborted) setError(errorMessage(error)) })
    return () => controller.abort()
  }, [groupId, retry, onChange])
  return <div className="group-picker">
    <label>{t('Grupo')}<select required={required} value={groupId ?? ''} disabled={loading} onChange={event => {
      const id = event.target.value ? Number(event.target.value) : null
      onChange({ groupId: id, targetId: null, ready: id === null }); setPlaces([])
    }}><option value="">{t(required ? 'Elige un grupo' : 'Solo en mi mapa privado')}</option>{groups.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}</select></label>
    {loading && <p className="muted small" role="status">{t('Cargando…')}</p>}
    {!loading && !error && !groups.length && <p className="muted small">{t('Todavía no tienes grupos. Puedes crearlos en Compartir.')}</p>}
    {groupId !== null && <label>{t('Sitio del grupo')}<select disabled={!value.ready} value={value.targetId ?? ''} onChange={event => onChange({ ...value, targetId: event.target.value ? Number(event.target.value) : null })}>
      <option value="">{t('Añadir este sitio al grupo')}</option>{places.map(place => <option key={place.id} value={place.id}>{place.name}</option>)}
    </select></label>}
    {groupId !== null && <p className="muted small">{t('Si el sitio ya está en el grupo, selecciónalo para unir las valoraciones.')}</p>}
    {error && <div role="alert" className="form-error">{t(error)} <button type="button" className="text-button" onClick={() => {
      if (groupId !== null) onChange({ groupId, targetId: null, ready: false })
      setRetry(current => current + 1)
    }}>{t('Reintentar')}</button></div>}
  </div>
}
