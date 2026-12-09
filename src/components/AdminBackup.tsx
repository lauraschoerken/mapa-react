import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api, apiBlob, errorMessage } from '../api'

interface Preview { rows: number; existingUsers: number; counts: Record<string, number> }
interface Space { store: string; totalBytes: number; usableBytes: number }
interface Copy { name: string; createdAt: string; sizeBytes: number }
interface Attempt { startedAt: string; finishedAt: string; trigger: string; ok: boolean; code: string; message: string; name: string | null }
interface StorageStatus {
  label: string; dataDirectory: string; databaseFile: string | null; databaseBytes: number | null; mediaDirectory: string
  attachmentFiles: number; attachmentBytes: number; markerRequired: boolean; markerPresent: boolean; space: Space | null
  backup: {
    configured: boolean; scheduleEnabled: boolean; cron: string; zone: string; nextRun: string | null; retention: number; directory: string | null
    markerPresent: boolean; space: Space | null; running: boolean; latest: Copy | null; copies: number; lastAttempt: Attempt | null; stale: boolean; maxAgeHours: number
  }
}
function formatBytes(bytes: number | null | undefined) {
  if (bytes == null) return '—'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']; let value = bytes, unit = 0
  while (value >= 1024 && unit < units.length - 1) { value /= 1024; unit++ }
  return `${value.toFixed(unit === 0 ? 0 : 1)} ${units[unit]}`
}
const when = (value: string | null | undefined) => value ? new Date(value).toLocaleString() : '—'

function StoragePanel() {
  const { t } = useTranslation()
  const [status, setStatus] = useState<StorageStatus | null>(null)
  const [error, setError] = useState('')
  const load = useCallback(() => {
    setError('')
    api<StorageStatus>('/admin/storage').then(setStatus).catch(error => setError(errorMessage(error)))
  }, [])
  useEffect(load, [load])
  const backup = status?.backup
  return <div className="storage-status">
    <h4>{t('Almacenamiento y copias del servidor')}</h4>
    {error && <p className="form-error" role="alert">{t(error)}</p>}
    {status && backup && <>
      <dl className="small">
        <dt>{t('Destino configurado')}</dt><dd>{status.label || t('Sin etiqueta')}</dd>
        <dt>{t('Datos (ruta dentro del contenedor)')}</dt><dd><code>{status.dataDirectory}</code></dd>
        <dt>{t('Base de datos')}</dt><dd>{formatBytes(status.databaseBytes)}</dd>
        <dt>{t('Adjuntos')}</dt><dd>{t('{{count}} archivos', { count: status.attachmentFiles })} · {formatBytes(status.attachmentBytes)}</dd>
        <dt>{t('Espacio libre (datos)')}</dt><dd>{status.space ? `${formatBytes(status.space.usableBytes)} / ${formatBytes(status.space.totalBytes)}` : '—'}</dd>
        <dt>{t('Marca de disco')}</dt><dd>{status.markerRequired ? (status.markerPresent ? t('Comprobada') : t('Falta')) : t('No exigida')}</dd>
        <dt>{t('Copias del servidor')}</dt><dd>{backup.configured ? <code>{backup.directory}</code> : t('No configuradas')}</dd>
        {backup.configured && <>
          <dt>{t('Programación')}</dt><dd>{backup.scheduleEnabled ? `${backup.cron} (${backup.zone}) · ${t('Próxima')}: ${when(backup.nextRun)}` : t('Desactivada')}</dd>
          <dt>{t('Espacio libre (copias)')}</dt><dd>{backup.space ? `${formatBytes(backup.space.usableBytes)} / ${formatBytes(backup.space.totalBytes)}` : '—'}</dd>
          <dt>{t('Última copia verificada')}</dt><dd>{backup.latest ? `${when(backup.latest.createdAt)} · ${formatBytes(backup.latest.sizeBytes)} · ${t('{{count}} guardadas (máx. {{max}})', { count: backup.copies, max: backup.retention })}` : t('Ninguna')}</dd>
          <dt>{t('Último intento')}</dt><dd>{backup.running ? t('En curso…') : backup.lastAttempt ? `${when(backup.lastAttempt.finishedAt)} · ${backup.lastAttempt.ok ? t('Correcto') : t(backup.lastAttempt.message)}` : t('Ninguno desde el arranque')}</dd>
        </>}
      </dl>
      {backup.configured && !backup.markerPresent && <p className="upgrade-notice" role="alert">{t('El destino de copias no tiene su marca: revisa que el disco esté montado.')}</p>}
      {backup.stale && <p className="upgrade-notice" role="alert">{t('No hay una copia verificada de las últimas {{hours}} horas.', { hours: backup.maxAgeHours })}</p>}
      <p className="muted small">{t('Las rutas son las del contenedor. Las copias del servidor solo protegen frente a errores de la app; para un fallo del disco hace falta una copia cifrada en otro disco.')}</p>
    </>}
    <button type="button" className="text-button" onClick={load}>{t('Actualizar estado')}</button>
  </div>
}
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
    <StoragePanel />
    <p className="muted">{t('El ZIP incluye datos, fotos y facturas. Contiene cuentas y hashes de contraseñas: guárdalo cifrado fuera de la app y no lo compartas.')}</p>
    <button className="secondary" disabled={busy} onClick={() => void run(async () => { download(await apiBlob('/admin/backup/archive'), true); setCopyMade(true) })}>{t('Descargar copia ZIP completa')}</button>
    <button className="text-button" disabled={busy} onClick={() => void run(async () => { download(await api('/admin/backup')) })}>{t('Descargar JSON (sin fotos ni facturas)')}</button>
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
