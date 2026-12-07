import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api, apiBlob, errorMessage } from '../api'

interface Preview { rows: number; existingUsers: number; counts: Record<string, number> }
function download(value: unknown, zip = false) {
  const url = URL.createObjectURL(value instanceof Blob ? value : new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url; link.download = `entre-sitios-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.${zip ? 'zip' : 'json'}`
  link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export default function AdminBackup() {
  const { t } = useTranslation()
  const [backup, setBackup] = useState<unknown>(null)
  const [archive, setArchive] = useState<File | null>(null)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [mode, setMode] = useState('MERGE')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [copyMade, setCopyMade] = useState(false)
  async function run(action: () => Promise<void>) {
    setBusy(true); setError('')
    try { await action() } catch (error) { setError(errorMessage(error)) } finally { setBusy(false) }
  }
  return <section className="form-section">
    <h3>{t('Administrador: copia completa')}</h3>
    <p className="muted">{t('El ZIP incluye datos, fotos y facturas. Contiene cuentas y hashes de contraseñas: guárdalo cifrado fuera de la app y no lo compartas.')}</p>
    <button className="secondary" disabled={busy} onClick={() => void run(async () => { download(await apiBlob('/admin/backup/archive'), true); setCopyMade(true) })}>{t('Descargar copia ZIP completa')}</button>
    <button className="text-button" disabled={busy} onClick={() => void run(async () => { download(await api('/admin/backup')) })}>{t('Descargar JSON (sin archivos)')}</button>
    <p className="muted small">{t('El JSON solo se puede restaurar si sus adjuntos siguen en el servidor. Para trasladar o proteger todo, usa ZIP (máximo 500 MB).')}</p>
    <label>{t('Revisar una copia JSON o ZIP')}<input type="file" accept=".json,.zip" disabled={busy} onChange={event => {
      const file = event.target.files?.[0]; event.target.value = ''; setPreview(null); setBackup(null); setArchive(null); setCopyMade(false)
      if (!file) return
      void run(async () => {
        if (file.name.toLowerCase().endsWith('.zip')) {
          if (file.size > 500 * 1024 * 1024) throw new Error('La copia supera 500 MB')
          const body = new FormData(); body.append('file', file)
          setPreview(await api<Preview>('/admin/backup/archive/preview', 'POST', body)); setArchive(file); return
        }
        if (file.size > 50 * 1024 * 1024) throw new Error('La copia supera 50 MB')
        let data: unknown
        try { data = JSON.parse(await file.text()) } catch (error) {
          if (error instanceof SyntaxError) throw new Error('La copia no es válida o no corresponde a esta versión')
          throw error
        }
        setPreview(await api<Preview>('/admin/backup/preview', 'POST', data)); setBackup(data)
      })
    }} /></label>
    {error && <p className="form-error" role="alert">{t(error)}</p>}
    {preview && <form onSubmit={event => {
      event.preventDefault(); const confirmation = String(new FormData(event.currentTarget).get('confirmation'))
      void run(async () => {
        if (archive) {
          const body = new FormData(); body.append('file', archive); body.append('mode', mode); body.append('confirmation', confirmation)
          await api('/admin/backup/archive/restore', 'POST', body)
        } else await api('/admin/backup/restore', 'POST', { backup, mode, confirmation })
        window.location.assign('/')
      })
    }}>
      <p className="muted">{t('Registros: {{rows}}. Cuentas que ya existen: {{users}}.', { rows: preview.rows, users: preview.existingUsers })}</p>
      <details><summary>{t('Detalle de la copia')}</summary>{Object.entries(preview.counts).map(([name, count]) => <p className="small" key={name}>{name}: {count}</p>)}</details>
      <label>{t('Cómo restaurar')}<select value={mode} onChange={event => setMode(event.target.value)}><option value="MERGE">{t('Combinar sin sobrescribir cuentas existentes')}</option><option value="REPLACE">{t('Reemplazar toda la base de datos')}</option></select></label>
      <p className="muted small">{t('Combinar reutiliza cuentas por correo y categorías/listas por nombre; añade copias de sitios y rutas. Conserva las contraseñas existentes. Reemplazar elimina los datos actuales. Se cerrarán todas las sesiones.')}</p>
      {!copyMade && <p className="upgrade-notice">{t('Descarga primero una copia actual y comprueba que se guardó antes de restaurar.')}</p>}
      <label className="checkbox"><input required type="checkbox" />{t('He comprobado que mi copia actual está guardada y entiendo el modo elegido')}</label>
      <label>{t('Escribe RESTAURAR para confirmar')}<input name="confirmation" required pattern="RESTAURAR" autoComplete="off" /></label>
      <button className="primary" disabled={busy || !copyMade}>{t('Restaurar copia')}</button>
    </form>}
  </section>
}
