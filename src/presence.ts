import type { Place, Point } from './models'

export interface Position extends Point { accuracy: number; timestamp: number }
export function distance(first: Point, second: Point) {
  const radians = (value: number) => value * Math.PI / 180
  const a = Math.sin(radians(second.latitude - first.latitude) / 2) ** 2
    + Math.cos(radians(first.latitude)) * Math.cos(radians(second.latitude)) * Math.sin(radians(second.longitude - first.longitude) / 2) ** 2
  return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)))
}
export function nearbyPlace(places: Place[], position: Position, now: number) {
  if (!Number.isFinite(position.accuracy) || position.accuracy < 0 || position.accuracy > 15 || now - position.timestamp > 15000 || position.timestamp > now + 1000) return null
  const nearby = places.map(place => ({ place, distance: distance(position, place) }))
    .filter(item => item.distance <= 15 && item.distance + position.accuracy <= 20).sort((a, b) => a.distance - b.distance)
  if (nearby.length > 1 && nearby[1].distance - nearby[0].distance < 5) return null
  return nearby[0]?.place ?? null
}
