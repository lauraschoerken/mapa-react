import { useState } from 'react'
import { Moon, Sun } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { languages } from '../i18n'

export default function Preferences() {
  const { t, i18n } = useTranslation()
  const [theme, setTheme] = useState(document.documentElement.dataset.theme)
  return <div className="preferences">
    <select aria-label={t('Idioma')} value={i18n.resolvedLanguage} onChange={event => { void i18n.changeLanguage(event.target.value) }}>
      {languages.map(language => <option value={language} key={language}>{({ es: 'Español', en: 'English', gl: 'Galego' })[language]}</option>)}
    </select>
    <button className="icon-button theme-toggle" aria-label={t(theme === 'dark' ? 'Tema claro' : 'Tema oscuro')} title={t(theme === 'dark' ? 'Tema claro' : 'Tema oscuro')} onClick={() => {
      const next = theme === 'dark' ? 'light' : 'dark'
      document.documentElement.dataset.theme = next
      localStorage.setItem('entre-sitios.theme', next)
      setTheme(next)
    }}>{theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</button>
  </div>
}
