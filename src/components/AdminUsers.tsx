import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api, errorMessage } from '../api'
import type { User } from '../models'

export default function AdminUsers({ user, onChange }: { user: User; onChange: (user: User) => void }) {
  const { t } = useTranslation()
  const [users, setUsers] = useState<User[]>([])
  const [editing, setEditing] = useState<number | null>(null)
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  useEffect(() => { api<User[]>('/admin/users').then(setUsers).catch(error => setError(errorMessage(error))) }, [])
  return <section className="form-section">
    <h3>{t('Administrador: cuentas')}</h3>
    <p className="muted small">{t('Puedes poner una contraseña nueva a otra persona sin conocer la anterior. Se cerrarán todas sus sesiones.')}</p>
    {error && <p className="form-error" role="alert">{t(error)}</p>}
    {message && <p className="small" role="status">{t(message)}</p>}
    <ul className="access-list">{users.map(item => <li key={item.id}>
      <span><strong>{item.displayName}</strong><small className="muted">{[item.username, item.email].filter(Boolean).join(' · ')}</small></span>
      <button className="small-button" aria-expanded={editing === item.id} onClick={() => { setEditing(editing === item.id ? null : item.id); setError(''); setMessage('') }}>{t(editing === item.id ? 'Cancelar' : 'Editar acceso')}</button>
      {editing === item.id && <form onSubmit={async event => {
        event.preventDefault(); const data = new FormData(event.currentTarget); const password = String(data.get('password') ?? '')
        setBusy(true); setError(''); setMessage('')
        try {
          const saved = await api<User>(`/admin/users/${item.id}/access`, 'PUT', { username: String(data.get('username')), password: password || null })
          setUsers(current => current.map(other => other.id === saved.id ? saved : other))
          if (saved.id === user.id) onChange(saved)
          setEditing(null); setMessage(password ? 'Acceso cambiado. Se han cerrado sus sesiones' : 'Datos guardados')
        } catch (error) { setError(errorMessage(error)) } finally { setBusy(false) }
      }}>
        <label>{t('Usuario para entrar (opcional)')}<input name="username" maxLength={50} pattern="[^@]*" autoComplete="off" autoCapitalize="none" defaultValue={item.username ?? ''} /></label>
        {item.id !== user.id && <label>{t('Contraseña nueva')}<input name="password" type="password" maxLength={72} autoComplete="new-password" placeholder={t('Déjala vacía para no cambiarla')} /></label>}
        <button className="secondary" disabled={busy}>{t('Guardar datos')}</button>
      </form>}
    </li>)}</ul>
    <button className="secondary" aria-expanded={creating} onClick={() => { setCreating(!creating); setError(''); setMessage('') }}>{t(creating ? 'Cancelar' : 'Crear cuenta')}</button>
    {creating && <form onSubmit={async event => {
      event.preventDefault(); const data = new FormData(event.currentTarget); const text = (name: string) => String(data.get(name) ?? '')
      setBusy(true); setError(''); setMessage('')
      try {
        const saved = await api<User>('/admin/users', 'POST', { displayName: text('displayName'), username: text('username'), email: text('email'), password: text('password') })
        setUsers(current => [...current, saved]); setCreating(false); setMessage('Cuenta creada')
      } catch (error) { setError(errorMessage(error)) } finally { setBusy(false) }
    }}>
      <label>{t('Nombre')}<input name="displayName" required maxLength={80} autoComplete="off" /></label>
      <label>{t('Usuario para entrar (opcional)')}<input name="username" maxLength={50} pattern="[^@]*" autoComplete="off" autoCapitalize="none" /></label>
      <label>{t('Email')}<input name="email" type="email" required maxLength={254} autoComplete="off" /></label>
      <label>{t('Contraseña')}<input name="password" type="password" required maxLength={72} autoComplete="new-password" /></label>
      <button className="secondary" disabled={busy}>{t('Crear cuenta')}</button>
    </form>}
  </section>
}
