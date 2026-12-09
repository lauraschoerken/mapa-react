import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus, X } from 'lucide-react'
import type { PlaceList } from '../models'
import { iconSymbol } from '../listIcons'
import ListIconPicker from './ListIconPicker'

export default function ListSelector({ lists, chosen, onChange, onCreate, disabled }: {
  lists: PlaceList[]; chosen: number[]; onChange: (ids: number[]) => void; onCreate: (name: string, icon: string) => Promise<void>; disabled?: boolean
}) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const [icon, setIcon] = useState('none')
  const [open, setOpen] = useState(false)
  const owned = lists.filter(list => list.owned)
  const normalized = query.trim().toLocaleLowerCase()
  const suggestions = owned.filter(list => !chosen.includes(list.id) && (!normalized || list.name.toLocaleLowerCase().includes(normalized)))
  const exact = owned.some(list => list.name.toLocaleLowerCase() === normalized)
  async function create() {
    if (!query.trim()) return
    try { await onCreate(query.trim(), icon); setQuery(''); setIcon('none') } catch { /* the parent shows the error */ }
  }
  return <fieldset className="list-selector" disabled={disabled}><legend>{t('Listas y etiquetas')}</legend>
    {chosen.map(id => <input key={id} type="hidden" name="listIds" value={id} />)}
    <div className="chip-row">
      {owned.filter(list => chosen.includes(list.id)).map(list => <span className="chip" key={list.id}>{iconSymbol(list.icon)} {list.name}
        <button type="button" aria-label={t('Quitar de {{name}}', { name: list.name })} onClick={() => onChange(chosen.filter(item => item !== list.id))}><X size={12} /></button></span>)}
      {!chosen.length && <span className="muted small">{t('Sin listas todavía')}</span>}
    </div>
    <div className="list-search">
      <input value={query} placeholder={t('Buscar o crear lista…')} aria-label={t('Buscar o crear lista…')} maxLength={120}
        onFocus={() => setOpen(true)} onChange={event => { setQuery(event.target.value); setOpen(true) }}
        onKeyDown={event => {
          if (event.key !== 'Enter') return
          event.preventDefault()
          if (suggestions.length && normalized) { onChange([...chosen, suggestions[0].id]); setQuery('') } else if (!exact) void create()
        }} />
      {open && <div className="list-suggestions">
        {suggestions.slice(0, 8).map(list => <button type="button" key={list.id} onClick={() => { onChange([...chosen, list.id]); setQuery('') }}>
          <span>{iconSymbol(list.icon) || '•'}</span>{list.name}<small>{list.placeIds.length}</small></button>)}
        {suggestions.length > 8 && <small className="muted">{t('Escribe para filtrar ({{count}} más)', { count: suggestions.length - 8 })}</small>}
        {normalized && !exact && <div className="list-create"><ListIconPicker value={icon} onChange={setIcon} />
          <button type="button" className="small-button" onClick={() => void create()}><Plus size={14} />{t('Crear «{{name}}»', { name: query.trim() })}</button></div>}
        {!suggestions.length && !normalized && <small className="muted">{t('Escribe un nombre para crear tu primera lista')}</small>}
      </div>}
    </div>
  </fieldset>
}
