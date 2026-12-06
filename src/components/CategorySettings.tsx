import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus, Trash2 } from 'lucide-react'
import { api, errorMessage } from '../api'
import { categories } from '../models'
import type { CustomCategory } from '../models'
import Preferences from './Preferences'

export default function CategorySettings({ items, onRefresh }: { items: CustomCategory[]; onRefresh: () => Promise<void> }) {
  const { t } = useTranslation()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  return <section className="settings-panel">
    <span className="eyebrow">{t('A TU MANERA')}</span><h2>{t('Ajustes')}</h2>
    <Preferences />
    <h3>{t('Categorías de lugares')}</h3><p className="muted">{t('Las categorías automáticas son sugerencias. Puedes cambiarlas y añadir las tuyas.')}</p>
    <div className="tags">{Object.entries(categories).filter(([key]) => key !== 'CUSTOM').map(([key, label]) => <span key={key} className="tag">{t(label)}</span>)}</div>
    <form onSubmit={async event => {
      event.preventDefault(); setBusy(true); setError('')
      const form = event.currentTarget
      try { await api('/categories', 'POST', { name: String(new FormData(form).get('name')) }); await onRefresh(); form.reset() }
      catch (error) { setError(errorMessage(error)) } finally { setBusy(false) }
    }}><label>{t('Nueva categoría')}<input name="name" required maxLength={60} /></label><button className="primary" disabled={busy}><Plus size={16} />{t('Añadir categoría')}</button></form>
    {error && <div role="alert" className="form-error">{t(error)}</div>}
    {items.map(item => <div className="custom-category" key={item.id}><strong>{item.name}</strong><button className="icon-button danger" aria-label={t('Eliminar {{name}}', { name: item.name })} disabled={busy} onClick={async () => {
      if (!window.confirm(t('¿Eliminar esta categoría?'))) return
      setBusy(true); setError('')
      try { await api(`/categories/${item.id}`, 'DELETE'); await onRefresh() }
      catch (error) { setError(errorMessage(error)) } finally { setBusy(false) }
    }}><Trash2 size={16} /></button></div>)}
    <p className="muted small">{t('Para eliminar una categoría, cambia primero los lugares que la utilizan.')}</p>
  </section>
}
