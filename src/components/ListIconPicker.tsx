import { useTranslation } from 'react-i18next'
import { listIcons } from '../listIcons'

export default function ListIconPicker({ initial = 'none' }: { initial?: string }) {
  const { t } = useTranslation()
  return <label>{t('Icono de la lista')}<select name="icon" defaultValue={initial}>
    {Object.entries(listIcons).map(([value, icon]) => <option key={value} value={value}>{icon.symbol} {t(icon.label)}</option>)}
  </select></label>
}
