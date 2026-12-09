import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { iconSuggestions, iconSymbol, isCustomIcon, listIcons } from '../listIcons'

export default function ListIconPicker({ initial = 'none', value, onChange }: { initial?: string; value?: string; onChange?: (icon: string) => void }) {
  const { t } = useTranslation()
  const [own, setOwn] = useState(initial)
  const [open, setOpen] = useState(false)
  const [custom, setCustom] = useState('')
  const current = value ?? own
  function choose(icon: string) { setOwn(icon); onChange?.(icon); setOpen(false); setCustom('') }
  const customValid = isCustomIcon(custom.trim())
  return <div className="icon-picker">
    <input type="hidden" name="icon" value={current} />
    <button type="button" className="icon-picker-trigger" aria-expanded={open} aria-label={t('Elegir icono')} title={t('Elegir icono')} onClick={() => setOpen(!open)}>
      {iconSymbol(current) || <span className="muted">＋</span>}
    </button>
    {open && <div className="icon-picker-panel" role="dialog" aria-label={t('Elegir icono')}>
      <div className="icon-grid">
        {Object.entries(listIcons).map(([key, icon]) => <button type="button" key={key} className={current === key ? 'active' : ''} title={t(icon.label)} aria-label={t(icon.label)} onClick={() => choose(key)}>{icon.symbol || '∅'}</button>)}
        {iconSuggestions.map(icon => <button type="button" key={icon} className={current === icon ? 'active' : ''} aria-label={icon} onClick={() => choose(icon)}>{icon}</button>)}
      </div>
      <div className="icon-custom">
        <input value={custom} maxLength={16} placeholder={t('Pega o escribe un emoji')} aria-label={t('Emoji personalizado')}
          onChange={event => setCustom(event.target.value)}
          onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); if (customValid) choose(custom.trim()) } }} />
        <button type="button" className="small-button" disabled={!customValid} onClick={() => choose(custom.trim())}>{t('Usar')}</button>
      </div>
      {custom && !customValid && <small className="muted">{t('Solo emojis, sin letras ni números')}</small>}
    </div>}
  </div>
}
