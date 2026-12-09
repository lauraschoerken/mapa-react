import type { PlaceList } from './models'

export const listIcons = {
  none: { symbol: '', label: 'Sin icono' },
  pin: { symbol: '\u{1F4CD}', label: 'Marcador' },
  heart: { symbol: '\u2764\uFE0F', label: 'Favorito' },
  star: { symbol: '\u2B50', label: 'Estrella' },
  ban: { symbol: '\u{1F6AB}', label: 'No volver' },
  return: { symbol: '\u21A9\uFE0F', label: 'Quiero volver' },
  shop: { symbol: '\u{1F6CD}\uFE0F', label: 'Tienda' },
  food: { symbol: '\u{1F37D}\uFE0F', label: 'Restaurante' },
  coffee: { symbol: '\u2615', label: 'Caf\u00e9' },
  icecream: { symbol: '\u{1F366}', label: 'Helado' },
  cinema: { symbol: '\u{1F3AC}', label: 'Cine' },
  nature: { symbol: '\u{1F333}', label: 'Naturaleza' },
  hotel: { symbol: '\u{1F3E8}', label: 'Alojamiento' },
  plane: { symbol: '\u2708\uFE0F', label: 'Viaje' },
  home: { symbol: '\u{1F3E0}', label: 'Casa' },
} as const
function isIcon(value: string): value is keyof typeof listIcons {
  return Object.prototype.hasOwnProperty.call(listIcons, value)
}
export const iconSuggestions = ['🍣', '🍕', '🍔', '🌮', '🍜', '🥐', '🍷', '🍺', '🍸', '🧁', '🍰', '🛒', '👗', '📚', '🎮', '🎭', '🎵', '🏛️', '🏖️', '⛰️', '🌸', '🐶', '👶', '💼', '💎', '🔥', '🎉', '🇯🇵', '🇮🇹', '🇪🇸']
export function isCustomIcon(value: string) {
  const points = Array.from(value).map(point => point.codePointAt(0) ?? 0)
  return value.length > 0 && value.length <= 16 && points.length <= 8 && !/[\s\p{L}\p{N}\p{Cc}]/u.test(value)
    && points.every(point => point >= 0x80) && points.some(point => point >= 0x2100)
}
export function iconSymbol(value: string | undefined) {
  if (!value) return ''
  return isIcon(value) ? listIcons[value].symbol : isCustomIcon(value) ? value : ''
}
export function mapListIcon(placeId: number, lists: PlaceList[], filter: string) {
  const list = filter ? lists.find(list => String(list.id) === filter && list.placeIds.includes(placeId))
    : lists.find(list => list.owned && list.placeIds.includes(placeId) && iconSymbol(list.icon))
  return iconSymbol(list?.icon)
}
