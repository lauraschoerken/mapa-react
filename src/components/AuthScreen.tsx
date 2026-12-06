import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowRight, MapPin, Route, Star } from 'lucide-react'
import { api, errorMessage, login } from '../api'
import type { User } from '../models'
import Preferences from './Preferences'

export default function AuthScreen({ onLogin }: { onLogin: (user: User) => void }) {
  const { t } = useTranslation()
  const [register, setRegister] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return <main className="auth-page">
    <div className="auth-preferences"><Preferences /></div>
    <section className="auth-story">
      <div className="brand"><span className="brand-icon"><MapPin size={22} /></span> entre sitios<span className="brand-dot">.</span></div>
      <span className="eyebrow">{t('NO TODOS LOS SITIOS SON UN LUGAR MÁS')}</span>
      <h1>{t('Tu mundo.')}<br />{t('Tus sitios.')}<br /><em>{t('Tus historias.')}</em></h1>
      <p>{t('Ese café al que siempre vuelves. El bar que no repetirías. El rincón que todavía te espera. Haz un mapa que hable de ti.')}</p>
      <div className="auth-features"><span><Star size={18} /> {t('Recuerda cómo fue')}</span><span><MapPin size={18} /> {t('Guarda lo que viene')}</span><span><Route size={18} /> {t('Traza tu próxima ruta')}</span></div>
      <div className="story-map"><span className="story-pin one"><MapPin /></span><span className="story-pin two"><Star /></span><span className="story-pin three"><MapPin /></span><div className="story-note">{t('Aquí empezó una buena historia ↗')}</div></div>
    </section>
    <section className="auth-form">
      <span className="eyebrow">{t('TU PRÓXIMA AVENTURA EMPIEZA AQUÍ')}</span>
      <h2>{t(register ? 'Crea tu propio mapa' : 'Qué bien verte de nuevo')}</h2>
      <p>{t(register ? 'Una cuenta, todos tus lugares. Solo tuyos.' : 'Tus lugares y recuerdos te están esperando.')}</p>
      <form onSubmit={async event => {
        event.preventDefault(); setBusy(true); setError('')
        const data = new FormData(event.currentTarget)
        const email = String(data.get('email'))
        const password = String(data.get('password'))
        try {
          if (register) await api('/auth/register', 'POST', { email, password, displayName: String(data.get('name')) })
          onLogin(await login(email, password))
        } catch (error) { setError(errorMessage(error)) }
        finally { setBusy(false) }
      }}>
        {register && <label>{t('Tu nombre')}<input name="name" required maxLength={80} autoComplete="name" placeholder={t('Cómo te llamamos')} /></label>}
        <label>{t('Email')}<input name="email" type="email" required maxLength={254} autoComplete="email" placeholder="tu@email.com" /></label>
        <label>{t('Contraseña')}<input name="password" type="password" required minLength={register ? 10 : 1} maxLength={72} autoComplete={register ? 'new-password' : 'current-password'} placeholder={t(register ? 'Mínimo 10 caracteres' : 'Tu contraseña')} /></label>
        {error && <div className="form-error" role="alert">{t(error)}</div>}
        <button className="primary" disabled={busy}>{t(busy ? 'Un momento…' : register ? 'Crear mi cuenta' : 'Entrar a mi mapa')}<ArrowRight size={18} /></button>
      </form>
      <div className="auth-switch">{t(register ? '¿Ya tienes cuenta?' : '¿Primera vez por aquí?')} <button className="text-button" onClick={() => { setRegister(!register); setError('') }}>{t(register ? 'Inicia sesión' : 'Crea tu cuenta')}</button></div>
      <p className="privacy-note">{t('Tus notas y visitas son privadas. Los mapas usan OpenStreetMap; las búsquedas y coordenadas de rutas se envían a sus proveedores, nunca tus valoraciones.')}</p>
    </section>
  </main>
}
