import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { messages } from './locales'

export const languages = ['es', 'en', 'gl'] as const
export type Language = typeof languages[number]
const storedLanguage = localStorage.getItem('entre-sitios.language')
const language = languages.find(value => value === storedLanguage) ?? 'es'
const entries = Object.entries(messages)
void i18n.use(initReactI18next).init({
  lng: language, fallbackLng: 'es', supportedLngs: [...languages],
  initAsync: false, keySeparator: false, nsSeparator: false,
  interpolation: { escapeValue: false },
  resources: {
    es: { translation: Object.fromEntries(entries.map(([key]) => [key, key])) },
    en: { translation: Object.fromEntries(entries.map(([key, values]) => [key, values[0]])) },
    gl: { translation: Object.fromEntries(entries.map(([key, values]) => [key, values[1]])) },
  },
})
document.documentElement.lang = language
document.title = i18n.t('Entre Sitios · Tu mapa personal')
i18n.on('languageChanged', value => {
  document.documentElement.lang = value
  localStorage.setItem('entre-sitios.language', value)
  document.title = i18n.t('Entre Sitios · Tu mapa personal')
})
const theme = localStorage.getItem('entre-sitios.theme')
document.documentElement.dataset.theme = theme === 'dark' || theme === 'light' ? theme
  : matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'

export default i18n

export function numericLocale() {
  return i18n.resolvedLanguage === 'gl' ? 'es-ES' : i18n.resolvedLanguage
}

export function formatVisitDate(value: string) {
  // Some embedded browsers do not ship Galician Intl date data.
  const date = new Date(`${value}T12:00:00`)
  const months = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
    'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
  return i18n.t('{{day}} de {{month}} de {{year}}', {
    day: date.getDate(), month: i18n.t(months[date.getMonth()]), year: date.getFullYear(),
  })
}

export function translateInstruction(instruction: string) {
  const [action, ...street] = instruction.split(' · ')
  const roundabout = action.match(/^Entra en la rotonda y toma la salida (\d+)(.*)$/)
  let translated: string
  if (roundabout) {
    translated = i18n.t('Entra en la rotonda y toma la salida {{exit}}', { exit: roundabout[1] }) + (roundabout[2] ? i18n.t(roundabout[2]) : '')
  } else {
    const suffix = [' a la izquierda', ' a la derecha', ' dando la vuelta'].find(value => action.endsWith(value))
    translated = suffix ? i18n.t(action.slice(0, -suffix.length)) + i18n.t(suffix) : i18n.t(action)
  }
  return translated + (street.length ? ` · ${street.join(' · ')}` : '')
}
