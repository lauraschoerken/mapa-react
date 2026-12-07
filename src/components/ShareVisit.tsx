import { useState } from 'react'
import { Share2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { api, errorMessage } from '../api'
import type { GroupSelection } from '../models'
import GroupPicker from './GroupPicker'
import { MediaConsent } from './VisitMedia'

export default function ShareVisit({ placeId, visitId, onClose, onGroups }: {
  placeId: number; visitId: number; onClose: () => void; onGroups: () => void
}) {
  const { t } = useTranslation()
  const [audience, setAudience] = useState('user')
  const [group, setGroup] = useState<GroupSelection>({ groupId: null, targetId: null, ready: true })
  const [includeNotes, setIncludeNotes] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  if (sent) return <div className="share-success" role="status"><strong>{t('Valoración compartida')}</strong><div className="form-actions"><button className="secondary" onClick={onClose}>{t('Cerrar')}</button><button className="primary" onClick={onGroups}>{t('Ver compartidas y grupos')}</button></div></div>
  return <form className="share-form" onSubmit={async event => {
    event.preventDefault(); setBusy(true); setError('')
    const data = new FormData(event.currentTarget)
    try {
      await api(`/places/${placeId}/visits/${visitId}/share`, 'POST', {
        recipientEmail: audience === 'user' ? String(data.get('email')) : null,
        groupId: audience === 'group' ? group.groupId : null,
        groupPlaceId: audience === 'group' ? group.targetId : null, includeNotes,
        includePhotos: data.get('includePhotos') === 'on', includeReceipts: data.get('includeReceipts') === 'on',
      })
      setSent(true)
    } catch (error) { setError(errorMessage(error)) } finally { setBusy(false) }
  }}>
    <h4><Share2 size={16} />{t('Compartir esta visita')}</h4>
    <fieldset className="editor-fields" disabled={busy}>
      <div className="segmented-tabs">{[['user', 'Un usuario'], ['group', 'Un grupo privado']].map(([value, label]) => <button type="button" key={value} className={audience === value ? 'active' : ''} onClick={() => setAudience(value)}>{t(label)}</button>)}</div>
      {audience === 'user' ? <label>{t('Correo del destinatario')}<input name="email" type="email" required maxLength={254} /></label>
        : <><GroupPicker required value={group} onChange={setGroup} /><button type="button" className="text-button" onClick={onGroups}>{t('Crear o unirme a un grupo')}</button></>}
      <label className="checkbox"><input type="checkbox" checked={includeNotes} onChange={event => setIncludeNotes(event.target.checked)} />{t('Incluir el texto de mi experiencia')}</label>
      <MediaConsent />
      <p className="muted small">{t('Se envían sitio, fecha y notas de 1 a 10. No se comparten compañía, gasto ni notas privadas del lugar.')}</p>
      <details className="exchange-help"><summary>{t('Qué ocurre con la copia compartida')}</summary><p className="muted small">{t('Se comparte una copia: editar o borrar tu visita original no cambia lo enviado. Puedes retirar la copia desde Compartir.')}</p>
        {audience === 'group' && <p className="muted small">{t('Retirar tu valoración no elimina la ficha colectiva del sitio. El creador puede eliminar el grupo completo.')}</p>}
      </details>
    </fieldset>
    {error && <div className="form-error" role="alert">{t(error)}</div>}
    <div className="form-actions"><button type="button" className="secondary" disabled={busy} onClick={onClose}>{t('Cancelar')}</button><button className="primary" disabled={busy || (audience === 'group' && (group.groupId === null || !group.ready))}><Share2 size={16} />{t(busy ? 'Guardando…' : 'Compartir')}</button></div>
  </form>
}
