import { categories, emptyAddress, isCategory } from './models'
import type { AddressParts, Category, Place, PlaceInput, Point, RouteMode, SavedRoute } from './models'

export interface ImportPlace { place: PlaceInput; customCategoryName: string | null; resolved: boolean; query: string }
export interface ImportRoute { name: string; stopIndexes: number[]; mode: RouteMode }
export interface ImportDraft { places: ImportPlace[]; routes: ImportRoute[]; warnings: string[] }
export interface PortableBundle { format: 'entre-sitios'; version: 1; places: { place: PlaceInput; customCategoryName: string | null }[]; routes: ImportRoute[] }
const normal = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const object = (value: unknown): Record<string, unknown> => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('El archivo no tiene un formato compatible')
  return value as Record<string, unknown>
}
const text = (value: unknown) => typeof value === 'string' ? value : ''
function json(value: string): unknown {
  try { return JSON.parse(value) }
  catch (error) {
    if (error instanceof SyntaxError) throw new Error('El archivo no tiene un formato compatible', { cause: error })
    throw error
  }
}
function flag(value: unknown): boolean {
  if (value == null || value === '' || value === false || value === 0 || value === '0' || (typeof value === 'string' && value.toLowerCase() === 'false')) return false
  if (value === true || value === 1 || value === '1' || (typeof value === 'string' && value.toLowerCase() === 'true')) return true
  throw new Error('El archivo no tiene un formato compatible')
}
function point(lat: unknown, lon: unknown): Point {
  if ((typeof lat !== 'number' && typeof lat !== 'string') || (typeof lon !== 'number' && typeof lon !== 'string')
    || String(lat).trim() === '' || String(lon).trim() === '') throw new Error('Coordenadas no válidas')
  const latitude = Number(lat), longitude = Number(lon)
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) throw new Error('Coordenadas no válidas')
  return { latitude, longitude }
}
function coordinateQuery(value: string): Point | null {
  const match = value.trim().match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/)
  return match ? point(match[1], match[2]) : null
}
function entry(name: string, address = '', coords: Point | null = null, metadata: Record<string, unknown> = {}): ImportPlace {
  const rawCategory = text(metadata.category)
  const upperCategory = normal(rawCategory).toUpperCase()
  const labelled = Object.entries(categories).find(([key, label]) => key !== 'CUSTOM' && normal(label) === normal(rawCategory))?.[0]
  const category: Category = isCategory(upperCategory) ? upperCategory : labelled && isCategory(labelled) ? labelled : rawCategory ? 'CUSTOM' : 'OTHER'
  if (metadata.status != null && metadata.status !== 'VISITED' && metadata.status !== 'WANT_TO_GO') throw new Error('El archivo no tiene un formato compatible')
  if (metadata.notes != null && typeof metadata.notes !== 'string') throw new Error('El archivo no tiene un formato compatible')
  const parts = { ...emptyAddress, extra: address }
  if (metadata.addressParts != null) {
    const source = object(metadata.addressParts)
    for (const key of Object.keys(parts) as (keyof AddressParts)[]) {
      if (typeof source[key] !== 'string') throw new Error('El archivo no tiene un formato compatible')
      parts[key] = text(source[key])
    }
  }
  return {
    place: { name, address, addressParts: parts, category, customCategoryId: null,
      latitude: coords?.latitude ?? 0, longitude: coords?.longitude ?? 0,
      status: metadata.status === 'VISITED' ? 'VISITED' : 'WANT_TO_GO',
      favorite: flag(metadata.favorite), recurrent: flag(metadata.recurrent), notes: text(metadata.notes) },
    customCategoryName: category === 'CUSTOM' ? text(metadata.customCategoryName) || (upperCategory !== 'CUSTOM' ? rawCategory : '') : null,
    resolved: coords !== null, query: [name, address].filter(Boolean).join(', '),
  }
}
function mode(value: unknown): RouteMode {
  if (value == null || value === '' || value === 'driving' || value === 'DRIVING') return 'DRIVING'
  if (value === 'walking' || value === 'WALKING') return 'WALKING'
  throw new Error('Solo se pueden importar rutas en coche o a pie')
}
function checked(draft: ImportDraft): ImportDraft {
  if (!draft.places.length || draft.places.length > 500 || draft.routes.length > 100) throw new Error('Importa entre 1 y 500 sitios y hasta 100 rutas por archivo')
  for (const item of draft.places) {
    if (!item.place.name.trim() || item.place.name.length > 120 || item.place.address.length > 500
      || item.place.notes.length > 4000 || (item.place.category === 'CUSTOM' && (!item.customCategoryName?.trim() || item.customCategoryName.length > 60))) throw new Error('Revisa los nombres, direcciones y categorías del archivo')
  }
  for (const route of draft.routes) {
    if (!route.name.trim() || route.name.length > 120 || route.stopIndexes.length < 2 || route.stopIndexes.length > 12
      || route.stopIndexes.some((index, position) => !Number.isInteger(index) || index < 0 || index >= draft.places.length
        || (position > 0 && index === route.stopIndexes[position - 1]))) throw new Error('La ruta contiene paradas no válidas')
  }
  return draft
}
export function parseGoogleLink(value: string): ImportDraft {
  const url = new URL(value)
  if (url.protocol !== 'https:' || url.username || url.password || url.port
    || !['google.com', 'www.google.com', 'maps.google.com', 'google.es', 'www.google.es', 'maps.google.es'].includes(url.hostname)) throw new Error('Usa un enlace HTTPS de Google Maps compatible')
  const params = url.searchParams
  const segments = url.pathname.split('/').map(segment => decodeURIComponent(segment.replace(/\+/g, ' ')))
  if (segments[1] !== 'maps' && !['maps.google.com', 'maps.google.es'].includes(url.hostname)) throw new Error('Usa un enlace HTTPS de Google Maps compatible')
  const isRoute = segments[2] === 'dir' || params.has('daddr') || params.has('destination')
  if (isRoute) {
    let stops: string[]
    if (params.has('destination') || params.has('daddr')) {
      const origin = params.get('origin') ?? params.get('saddr') ?? ''
      const destination = params.get('destination') ?? params.get('daddr') ?? ''
      stops = [origin, ...(params.get('waypoints')?.split('|') ?? []), destination]
    } else {
      const end = segments.findIndex((segment, index) => index > 2 && (segment.startsWith('@') || segment.startsWith('data=')))
      stops = segments.slice(3, end === -1 ? undefined : end)
      if (stops.at(-1) === '') stops.pop()
    }
    if (stops.length < 2 || stops.length > 12 || stops.some(stop => !stop.trim() || ['current location', 'your location', 'tu ubicacion', 'mi ubicacion'].includes(normal(stop)))) throw new Error('El enlace debe incluir de 2 a 12 paradas y un origen concreto')
    const places = stops.map(stop => entry(stop, '', coordinateQuery(stop)))
    const travelMode = params.get('travelmode') ?? (/!3e2(?:!|$)/.test(value) ? 'walking' : /!3e0(?:!|$)/.test(value) ? 'driving' : /!3e[134](?:!|$)/.test(value) ? 'unsupported' : null)
    return checked({ places, routes: [{ name: 'Ruta de Google Maps', stopIndexes: places.map((_, index) => index), mode: mode(travelMode) }],
      warnings: travelMode === null ? ['El enlace no especifica el modo. Revisa coche o a pie antes de importar.'] : [] })
  }
  let name = params.get('query') ?? params.get('q') ?? (['place', 'search'].includes(segments[2]) ? segments[3] : '') ?? ''
  if (!name) throw new Error('Este enlace no permite leer los sitios de la lista de Google. Exporta la lista con Takeout y selecciona su CSV; se creará una lista con ese nombre.')
  let coords = coordinateQuery(name)
  if (!coords && segments[2] === 'place') {
    const pairs = [...value.matchAll(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/g)]
    if (pairs.length === 1) coords = point(pairs[0][1], pairs[0][2])
  }
  name = name.trim()
  return checked({ places: [entry(name, '', coords)], routes: [], warnings: [] })
}
function parseCsv(source: string): string[][] {
  const delimiter = source.split(/\r?\n/, 1)[0].includes(';') ? ';' : ','
  const rows: string[][] = []
  let row: string[] = [], field = '', quoted = false
  for (let i = 0; i < source.length; i++) {
    const char = source[i]
    if (char === '"') {
      if (quoted && source[i + 1] === '"') { field += '"'; i++ }
      else quoted = !quoted
    } else if (!quoted && char === delimiter) { row.push(field); field = '' }
    else if (!quoted && (char === '\r' || char === '\n')) {
      row.push(field); if (row.some(value => value.trim())) rows.push(row)
      row = []; field = ''; if (char === '\r' && source[i + 1] === '\n') i++
    } else field += char
  }
  if (quoted) throw new Error('El CSV contiene comillas sin cerrar')
  row.push(field); if (row.some(value => value.trim())) rows.push(row)
  return rows
}
function routesFrom(value: unknown): ImportRoute[] {
  if (!Array.isArray(value)) throw new Error('El archivo no tiene un formato compatible')
  return value.map(raw => {
    const route = object(raw)
    if (!Array.isArray(route.stopIndexes) || !route.stopIndexes.every(index => typeof index === 'number')) throw new Error('La ruta contiene paradas no válidas')
    return { name: text(route.name), stopIndexes: route.stopIndexes, mode: mode(route.mode) }
  })
}
export function parseMapFile(source: string, filename: string): ImportDraft {
  source = source.replace(/^\uFEFF/, '')
  const warnings: string[] = []
  let places: ImportPlace[] = [], routes: ImportRoute[] = []
  if (/\.csv$/i.test(filename)) {
    const rows = parseCsv(source), headers = rows.shift()?.map(normal) ?? []
    const cell = (row: string[], ...names: string[]) => row[headers.findIndex(header => names.includes(header))] ?? ''
    places = rows.map(row => {
      const name = cell(row, 'title', 'name', 'nombre', 'titulo')
      const address = cell(row, 'address', 'direccion', 'location')
      const lat = cell(row, 'latitude', 'latitud', 'lat'), lon = cell(row, 'longitude', 'longitud', 'lon', 'lng')
      const link = cell(row, 'url', 'google maps url')
      let coords: Point | null = lat || lon ? point(lat, lon) : null
      if (!coords && link && /^https:\/\/(?:www\.)?google\.com\/maps\/(?:place|search)/.test(link)) {
        const linked = parseGoogleLink(link).places[0]
        coords = linked.resolved ? linked.place : null
      }
      return entry(name, address, coords, { notes: cell(row, 'note', 'comment', 'notes', 'nota', 'comentario'),
        category: cell(row, 'category', 'categoria'), status: cell(row, 'status', 'estado') || undefined,
        favorite: cell(row, 'favorite', 'favorito'), recurrent: cell(row, 'recurrent', 'recurrente') })
    })
    if (places.some(place => !place.resolved)) warnings.push('Este CSV no incluye todas las coordenadas. Busca y confirma cada sitio pendiente antes de importar.')
  } else if (/\.kml$/i.test(filename)) {
    const doc = new DOMParser().parseFromString(source, 'application/xml')
    if (doc.getElementsByTagName('parsererror').length || /<!DOCTYPE|<!ENTITY/i.test(source)) throw new Error('El KML no es válido')
    const descendants = (element: Element | Document, name: string) => Array.from(element.getElementsByTagNameNS('*', name))
    for (const placemark of descendants(doc, 'Placemark')) {
      const coordinates = descendants(descendants(placemark, 'Point')[0] ?? placemark, 'coordinates')[0]?.textContent
      const data: Record<string, unknown> = {}
      descendants(placemark, 'Data').forEach(item => { const key = item.getAttribute('name'); if (key) data[key] = descendants(item, 'value')[0]?.textContent ?? '' })
      if (data.addressParts) data.addressParts = json(text(data.addressParts))
      if (data.entreSitiosRoute) { routes.push(...routesFrom(json(text(data.entreSitiosRoute)))); continue }
      if (!descendants(placemark, 'Point').length) { warnings.push('Se omitió un trazado sin paradas. Para traer una ruta, utiliza su enlace con origen y destino.'); continue }
      if (!coordinates) throw new Error('Coordenadas no válidas')
      const values = coordinates.trim().split(',')
      places.push(entry(descendants(placemark, 'name')[0]?.textContent ?? '', text(data.address), point(values[1], values[0]), data))
    }
  } else {
    const data = object(json(source))
    if (data.format === 'entre-sitios' && data.version === 1 && Array.isArray(data.places)) {
      places = data.places.map(raw => {
        const item = object(raw), place = object(item.place)
        return entry(text(place.name), text(place.address), point(place.latitude, place.longitude), { ...place, customCategoryName: item.customCategoryName })
      })
      routes = routesFrom(data.routes)
    } else if (data.type === 'FeatureCollection' && Array.isArray(data.features)) {
      for (const raw of data.features) {
        const feature = object(raw), geometry = object(feature.geometry), props = object(feature.properties ?? {})
        if (geometry.type === 'LineString' && props.entreSitiosRoute) { routes.push(...routesFrom([props.entreSitiosRoute])); continue }
        if (geometry.type !== 'Point') { warnings.push('Se omitió un trazado sin paradas. Para traer una ruta, utiliza su enlace con origen y destino.'); continue }
        if (!Array.isArray(geometry.coordinates)) throw new Error('Coordenadas no válidas')
        const location = props.Location == null ? {} : object(props.Location)
        places.push(entry(text(props.name) || text(props.Title) || text(location['Business Name']),
          text(props.address) || text(location.Address), point(geometry.coordinates[1], geometry.coordinates[0]), props))
      }
    } else throw new Error('El archivo no tiene un formato compatible')
  }
  if (!places.length && warnings.length) throw new Error(warnings[0])
  if (/favorit|starred|destacad/i.test(filename)) places.forEach(item => { item.place.favorite = true })
  if (/visitad|visited/i.test(filename)) places.forEach(item => { item.place.status = 'VISITED' })
  return checked({ places, routes, warnings: [...new Set(warnings)] })
}
export function bundle(places: Place[], routes: SavedRoute[], includeNotes: boolean): PortableBundle {
  return {
    format: 'entre-sitios', version: 1,
    places: places.map(place => ({
      place: { name: place.name, address: place.address, addressParts: place.addressParts, latitude: place.latitude, longitude: place.longitude,
        category: place.category, customCategoryId: null, status: place.status, favorite: place.favorite, recurrent: place.recurrent, notes: includeNotes ? place.notes : '' },
      customCategoryName: place.customCategoryName,
    })),
    routes: routes.map(route => ({ name: route.name, mode: route.mode, stopIndexes: route.stopIds.map(id => {
      const index = places.findIndex(place => place.id === id)
      if (index === -1) throw new Error('La ruta contiene paradas no válidas')
      return index
    }) })),
  }
}
export function serializeMap(data: PortableBundle, format: 'json' | 'geojson' | 'kml'): string {
  if (format === 'json') return JSON.stringify(data, null, 2)
  if (format === 'geojson') return JSON.stringify({ type: 'FeatureCollection', features: [
    ...data.places.map(item => ({ type: 'Feature', properties: { ...item.place, customCategoryName: item.customCategoryName },
      geometry: { type: 'Point', coordinates: [item.place.longitude, item.place.latitude] } })),
    ...data.routes.map(route => ({ type: 'Feature', properties: { name: route.name, entreSitiosRoute: route },
      geometry: { type: 'LineString', coordinates: route.stopIndexes.map(index => [data.places[index].place.longitude, data.places[index].place.latitude]) } })),
  ] }, null, 2)
  const escape = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')
  return `<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document>${data.places.map(item => {
    const fields = { name: item.place.name, category: item.place.category, customCategoryName: item.customCategoryName ?? '',
      address: item.place.address, addressParts: JSON.stringify(item.place.addressParts), status: item.place.status, favorite: String(item.place.favorite), recurrent: String(item.place.recurrent), notes: item.place.notes }
    return `<Placemark><name>${escape(item.place.name)}</name><ExtendedData>${Object.entries(fields).map(([key, value]) => `<Data name="${key}"><value>${escape(value)}</value></Data>`).join('')}</ExtendedData><Point><coordinates>${item.place.longitude},${item.place.latitude}</coordinates></Point></Placemark>`
  }).join('')}${data.routes.map(route => `<Placemark><name>${escape(route.name)}</name><ExtendedData><Data name="entreSitiosRoute"><value>${escape(JSON.stringify([route]))}</value></Data></ExtendedData><LineString><coordinates>${route.stopIndexes.map(index => `${data.places[index].place.longitude},${data.places[index].place.latitude}`).join(' ')}</coordinates></LineString></Placemark>`).join('')}</Document></kml>`
}
export function googlePlaceUrl(place: Point) {
  const url = new URL('https://www.google.com/maps/search/')
  url.search = new URLSearchParams({ api: '1', query: `${place.latitude},${place.longitude}` }).toString()
  return url.toString()
}
export function googleRouteUrls(stops: Point[], mode: RouteMode): string[] {
  if (stops.length < 2) throw new Error('La ruta contiene paradas no válidas')
  const urls: string[] = []
  for (let start = 0; start < stops.length - 1; start += 4) {
    const segment = stops.slice(start, start + 5)
    const coordinate = (point: Point) => `${point.latitude},${point.longitude}`
    const url = new URL('https://www.google.com/maps/dir/')
    url.search = new URLSearchParams({ api: '1', origin: coordinate(segment[0]), destination: coordinate(segment[segment.length - 1]),
      travelmode: mode === 'WALKING' ? 'walking' : 'driving', ...(segment.length > 2 ? { waypoints: segment.slice(1, -1).map(coordinate).join('|') } : {}) }).toString()
    if (url.toString().length > 2048) throw new Error('El enlace de la ruta es demasiado largo')
    urls.push(url.toString())
  }
  return urls
}
