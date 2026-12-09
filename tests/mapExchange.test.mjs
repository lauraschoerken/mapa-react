import test from 'node:test'
import assert from 'node:assert/strict'
import { bundle, googleRouteUrls, parseGoogleLink, parseMapFile, serializeMap } from '../src/mapExchange.ts'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createInstance } from 'i18next'
import { I18nextProvider } from 'react-i18next'
import RatingFields from '../src/components/RatingFields.tsx'
import { nearbyPlace } from '../src/presence.ts'
import { iconSymbol, mapListIcon } from '../src/listIcons.ts'
import { attachmentData } from '../src/visitMedia.ts'

test('list marker prefers filtered list, otherwise first owned matching icon, with no untrusted HTML', () => {
  const lists = [
    { id: 1, owned: false, icon: 'shop', placeIds: [20] },
    { id: 2, owned: true, icon: 'none', placeIds: [20] },
    { id: 3, owned: true, icon: 'ban', placeIds: [20] },
    { id: 4, owned: true, icon: 'heart', placeIds: [20] },
  ]
  assert.equal(mapListIcon(20, lists, ''), iconSymbol('ban'))
  assert.equal(mapListIcon(20, lists, '4'), iconSymbol('heart'))
  assert.equal(mapListIcon(20, lists, '2'), '')
  assert.equal(mapListIcon(99, lists, ''), '')
  assert.equal(iconSymbol('<img onerror=alert(1)>'), '')
  assert.equal(iconSymbol('🍣'), '🍣')
  assert.equal(iconSymbol('🇯🇵'), '🇯🇵')
  for (const invalid of ['abc', '🍣a', '🍣 🍕', '1️⃣', '€', '🍣🍣🍣🍣🍣🍣🍣🍣🍣']) assert.equal(iconSymbol(invalid), '', invalid)
})
test('multipart visit payload keeps photo and receipt files separate, including invalid empty files for server validation', async () => {
  const form = new FormData()
  form.append('photos', new File(['photo'], 'a.png'))
  form.append('receipts', new File([], 'empty.pdf'))
  const payload = attachmentData('visit', { rating: 7 }, form)
  assert.equal(JSON.parse(await payload.get('visit').text()).rating, 7)
  assert.equal(payload.get('photos').name, 'a.png')
  assert.equal(payload.get('receipts').name, 'empty.pdf')
  assert.equal(attachmentData('visit', {}, new FormData()), undefined)
})

const places = [0, 1].map(index => ({
  id: index + 20, name: `Sitio ${index}`, category: index ? 'BAR' : 'CUSTOM', customCategoryId: index ? null : 99,
  customCategoryName: index ? null : 'Con amigas', address: 'Madrid', latitude: 40.4 + index, longitude: -3.7 + index,
  addressParts: { street: '', number: '', district: '', city: 'Madrid', region: '', postalCode: '28001', country: '', extra: '' },
  notes: 'Private note', favorite: !index, recurrent: !index, status: index ? 'WANT_TO_GO' : 'VISITED',
  companions: 'Must not be exported',
}))
const routes = [{ id: 50, name: 'Paseo', mode: 'WALKING', stopIds: [21, 20, 21] }]

test('JSON and GeoJSON preserve flags, custom categories, structured addresses and route order, excluding private notes by default', () => {
  for (const format of ['json', 'geojson']) {
    const output = serializeMap(bundle(places, routes, false), format)
    assert.ok(!output.includes('Private note') && !output.includes('Must not be exported'))
    const imported = parseMapFile(output, `sitios.${format}`)
    assert.equal(imported.places[0].place.favorite, true)
    assert.equal(imported.places[0].place.recurrent, true)
    assert.equal(imported.places[0].place.status, 'VISITED')
    assert.equal(imported.places[0].place.addressParts.postalCode, '28001')
    assert.equal(imported.places[0].customCategoryName, 'Con amigas')
    assert.deepEqual(imported.routes[0], { name: 'Paseo', mode: 'WALKING', stopIndexes: [1, 0, 1] })
  }
})
test('long routes are split into mobile-compatible links without losing stops, including optional origin', () => {
  const points = Array.from({ length: 13 }, (_, index) => ({ latitude: 40 + index / 100, longitude: -3 + index / 100 }))
  const urls = googleRouteUrls(points, 'WALKING')
  const restored = []
  urls.forEach((value, index) => {
    const url = new URL(value)
    assert.equal(url.searchParams.get('api'), '1')
    assert.equal(url.searchParams.get('travelmode'), 'walking')
    assert.ok(value.length <= 2048)
    const segment = parseGoogleLink(value)
    assert.ok(segment.places.length <= 5)
    restored.push(...segment.places.slice(index ? 1 : 0).map(item => [item.place.latitude, item.place.longitude]))
  })
  assert.deepEqual(restored, points.map(point => [point.latitude, point.longitude]))
})
test('a Google viewport is not mistaken for the POI, and named route stops need confirmation', () => {
  const poi = parseGoogleLink('https://www.google.com/maps/place/Cafe/@40,-3,14z/data=!8m2!3d42.88!4d-8.54')
  assert.equal(poi.places[0].place.latitude, 42.88)
  const unresolved = parseGoogleLink('https://www.google.com/maps/place/Cafe/@40,-3,14z')
  assert.equal(unresolved.places[0].resolved, false)
  const route = parseGoogleLink('https://www.google.com/maps/dir/Madrid/Santiago+de+Compostela/@40,-3,8z')
  assert.deepEqual(route.places.map(item => item.place.name), ['Madrid', 'Santiago de Compostela'])
  assert.ok(route.places.every(item => !item.resolved))
})
test('Takeout CSV quoting, newlines and missing coordinates remain explicit rather than guessing a location', () => {
  const csv = 'Title,Note,URL\r\n"Bar, Cafe","Mi nota\ncon ""comillas""",https://maps.app.goo.gl/Abc\r\n'
  const result = parseMapFile(csv, 'Favorites.csv')
  assert.equal(result.places[0].place.name, 'Bar, Cafe')
  assert.equal(result.places[0].place.notes, 'Mi nota\ncon "comillas"')
  assert.equal(result.places[0].place.favorite, true)
  assert.equal(result.places[0].resolved, false)
  assert.equal(result.warnings.length, 1)
  const flags = parseMapFile('Title,Latitude,Longitude,Category,Status,Favorite,Recurrent\nBar,40.4,-3.7,Restaurante,VISITED,TRUE,false', 'sites.csv')
  assert.equal(flags.places[0].place.category, 'RESTAURANT')
  assert.equal(flags.places[0].place.favorite, true)
  assert.throws(() => parseMapFile('Title,Note\n"Unclosed,note', 'saved.csv'), /comillas/)
})
test('invalid coordinates, missing origins, unsupported modes and foreign route indexes fail explicitly', () => {
  assert.throws(() => parseGoogleLink('https://www.google.com/maps/dir/?api=1&destination=Madrid'), /origen concreto/)
  assert.throws(() => parseGoogleLink('https://www.google.com/maps/dir/?origin=Madrid&destination=Paris&travelmode=transit'), /coche o a pie/)
  assert.throws(() => parseGoogleLink('https://www.google.com/maps/search/?query=91,0'), /Coordenadas/)
  const data = bundle(places, routes, false); data.routes[0].stopIndexes = [0, 999]
  assert.throws(() => parseMapFile(JSON.stringify(data), 'invalid.json'), /paradas/)
  assert.throws(() => parseMapFile(JSON.stringify({ type: 'FeatureCollection', features: [{ geometry: { type: 'LineString', coordinates: [[0, 0], [1, 1]] } }] }), 'line.geojson'), /trazado/)
})

test('star fields expose keyboard-accessible choices and preserve saved scores and unscored details when editing', async () => {
  const i18n = createInstance()
  await i18n.init({ lng: 'es', initAsync: false, resources: { es: { translation: {} } } })
  const html = renderToStaticMarkup(createElement(I18nextProvider, { i18n },
    createElement(RatingFields, { initial: { rating: 2, foodRating: null, atmosphereRating: 10, serviceRating: 1 } })))
  const radios = [...html.matchAll(/<input\b[^>]*type="radio"[^>]*>/g)].map(([tag]) => ({
    name: tag.match(/\bname="([^"]*)"/)?.[1],
    value: tag.match(/\bvalue="([^"]*)"/)?.[1],
    checked: /\bchecked=/.test(tag),
    required: /\brequired=/.test(tag),
    accessible: /\baria-label=/.test(tag),
  }))
  assert.deepEqual(Object.fromEntries(radios.filter(input => input.checked).map(input => [input.name, input.value])),
    { rating: '2', foodRating: '', atmosphereRating: '10', serviceRating: '1' })
  assert.equal(radios.filter(input => input.name === 'rating' && input.required && input.accessible).length, 10)
  for (const name of ['foodRating', 'atmosphereRating', 'serviceRating']) {
    assert.ok(radios.some(input => input.name === name && input.value === '' && !input.required))
  }
})

test('presence only accepts fresh accurate readings almost on the place, rejecting nearby-but-not-inside and ambiguous businesses', () => {
  const now = 1700000000000
  const point = { latitude: 42.88, longitude: -8.54, accuracy: 4, timestamp: now }
  const site = { ...places[0], latitude: point.latitude, longitude: point.longitude }
  assert.equal(nearbyPlace([site], point, now)?.id, site.id)
  assert.equal(nearbyPlace([site], { ...point, accuracy: 25 }, now), null)
  assert.equal(nearbyPlace([site], { ...point, timestamp: now - 16000 }, now), null)
  assert.equal(nearbyPlace([site], { ...point, latitude: point.latitude + .0003 }, now), null)
  assert.equal(nearbyPlace([site, { ...site, id: 999 }], point, now), null)
  assert.equal(nearbyPlace([site], { ...point, accuracy: 15, latitude: point.latitude + .0001 }, now), null)
})
