import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api, errorMessage } from '../api'
import { describeDevice } from '../describeDevice'
import { numericLocale } from '../i18n'
import type { User } from '../models'

interface Session { id: string; userAgent: string | null; createdAt: string; lastSeenAt: string; current: boolean }

export default function AccountPanel({ user, onChange }: { user: User; onChange: (user: User) => void }) {
  const { t } = useTranslation()
  const [sessions, setSessions] = useState<Session[]>([])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const load = useCallback(async () => setSessions(await api<Session[]>('/auth/sessions')), [])
  useEffect(() => { load().catch(error => setError(errorMessage(error))) }, [load])
  async function run(action: () => Promise<unknown>, done = '') {
    setBusy(true); setError(''); setMessage('')
    try { await action(); await load(); setMessage(done); return true }
    catch (error) { setError(errorMessage(error)); return false }
    finally { setBusy(false) }
  }
  return <section className="settings-panel account-panel">
    <h3>{t('Tu cuenta')}</h3>
    <p className="muted small">{user.email}</p>
    <form onSubmit={event => {
      event.preventDefault(); const data = new FormData(event.currentTarget)
      void run(async () => onChange(await api<User>('/auth/me', 'PATCH', { displayName: String(data.get('displayName')), username: String(data.get('username')) })), 'Datos guardados')
    }}>
      <label>{t('Tu nombre')}<input name="displayName" required maxLength={80} autoComplete="name" defaultValue={user.displayName} /></label>
      <label>{t('Usuario para entrar (opcional)')}<input name="username" maxLength={50} pattern="[^@]*" autoComplete="username" autoCapitalize="none" defaultValue={user.username ?? ''} /></label>
      <button className="secondary" disabled={busy}>{t('Guardar datos')}</button>
    </form>
    <form onSubmit={event => {
      event.preventDefault(); const form = event.currentTarget; const data = new FormData(form)
      void run(() => api('/auth/me/password', 'PATCH', { currentPassword: String(data.get('current')), newPassword: String(data.get('new')) }),
        'Contraseña cambiada. Se han cerrado las demás sesiones').then(ok => { if (ok) form.reset() })
    }}>
      <label>{t('Contraseña actual')}<input name="current" type="password" required maxLength={72} autoComplete="current-password" /></label>
      <label>{t('Contraseña nueva')}<input name="new" type="password" required maxLength={72} autoComplete="new-password" /></label>
      <button className="secondary" disabled={busy}>{t('Cambiar contraseña')}</button>
    </form>
    {error && <p className="form-error" role="alert">{t(error)}</p>}
    {message && <p className="small" role="status">{t(message)}</p>}
    <h3>{t('Sesiones abiertas')}</h3>
    <p className="muted small">{t('Cada sesión dura un año desde el último uso.')}</p>
    <ul className="access-list">{sessions.map(session => <li key={session.id}>
      <span><strong>{describeDevice(session.userAgent) ?? t('Dispositivo desconocido')}</strong>
        <small className="muted">{session.current ? t('Este dispositivo') : `${t('Último uso')}: ${new Date(session.lastSeenAt).toLocaleString(numericLocale())}`}</small></span>
      {!session.current && <button className="small-button" disabled={busy} onClick={() => void run(() => api(`/auth/sessions/${session.id}`, 'DELETE'))}>{t('Cerrar')}</button>}
    </li>)}</ul>
    {sessions.length > 1 && <button className="secondary" disabled={busy} onClick={() => void run(() => api('/auth/sessions', 'DELETE'))}>{t('Cerrar las demás sesiones')}</button>}
  </section>
}
