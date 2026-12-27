export interface User { id: number; email: string; displayName: string; admin: boolean; username: string | null }
export type Category = 'BAR' | 'RESTAURANT' | 'CAFE' | 'NATURE' | 'CULTURE' | 'SUPERMARKET' | 'SHOP' | 'CINEMA' | 'THEATRE' | 'HOTEL' | 'OTHER' | 'CUSTOM'
export interface AddressParts { street: string; number: string; district: string; city: string; region: string; postalCode: string; country: string; extra: string }
export interface CustomCategory { id: number; name: string }
export interface PlaceInput {
  name: string
  category: Category
  address: string
  addressParts: AddressParts
  customCategoryId: number | null
  latitude: number
  longitude: number
  status: 'WANT_TO_GO' | 'VISITED'
  notes: string
  favorite: boolean
  recurrent: boolean
}
export interface Ratings {
  visitCount: number
  overall: number | null
  food: number | null
  atmosphere: number | null
  service: number | null
}
export type RatingDimension = Exclude<keyof Ratings, 'visitCount'>
export interface Place extends PlaceInput { id: number; ratings: Ratings; customCategoryName: string | null; photos?: string[] }
export interface VisitInput {
  visitedOn: string
  rating: number
  foodRating: number | null
  atmosphereRating: number | null
  serviceRating: number | null
  companions: string
  notes: string
  cost: number | null
  wouldReturn: boolean
}
export interface Attachment { id: number; kind: 'PHOTO' | 'RECEIPT'; name: string; contentType: string; size: number; url: string }
export interface Visit extends VisitInput { id: number; placeId: number; attachments: Attachment[] }
export type RouteMode = 'DRIVING' | 'WALKING'
export interface SavedRoute { id: number; name: string; stopIds: number[]; mode: RouteMode; completed: boolean; notes: string }
export interface Point { latitude: number; longitude: number }
export interface Bounds { south: number; north: number; west: number; east: number }
export interface SearchResult extends Point { name: string; address: string; category: Category; addressParts: AddressParts; bounds?: Bounds | null }
export interface GroupSelection { groupId: number | null; targetId: number | null; ready: boolean }
export interface PlaceEntry { place: PlaceInput; visit: VisitInput | null; groupId: number | null; groupPlaceId: number | null; includeNotes: boolean; listIds: number[]; includePhotos?: boolean; includeReceipts?: boolean }
export type MemberState = 'PENDING' | 'ACCEPTED'
export interface ListMember { userId: number; email: string; name: string; state: MemberState }
export interface PlaceList {
  id: number; name: string; owned: boolean; publicToken: string | null; placeIds: number[]; emails: string[]; groupIds: number[]; icon: string
  ownerName: string; members: ListMember[]; access: 'OWNER' | 'DIRECT' | 'GROUP'
}
export interface ListReview extends Pick<VisitInput, 'visitedOn' | 'rating' | 'foodRating' | 'atmosphereRating' | 'serviceRating' | 'notes' | 'wouldReturn'> { photos: Attachment[] }
export interface ListSite extends Point { id: number; name: string; category: Category; categoryLabel: string; address: string; rating: number | null; photos: string[]; reviews: ListReview[] }
export interface ListContents { name: string; places: ListSite[]; icon: string; ownerName: string | null }
export interface ListInvitation { id: number; name: string; icon: string; ownerName: string; placeCount: number }
export interface GroupInvitation { id: number; name: string; ownerName: string; memberCount: number }
export interface Inbox { lists: ListInvitation[]; groups: GroupInvitation[] }
export interface GroupList { id: number; name: string; icon: string; ownerName: string; placeCount: number; owned: boolean }
export interface GroupDetails { members: { userId: number; name: string; owner: boolean }[]; pending: { userId: number; email: string; name: string }[]; lists: GroupList[] }
export type PresenceMode = 'OFF' | 'ASK' | 'AUTO'
export interface Checkin { id: number; placeId: number; checkedAt: string }
export interface ReverseResult { name: string; address: string; category: Category; addressParts: AddressParts }
export interface ReviewGroup { id: number; name: string; ownerId: number; inviteCode: string | null; memberCount: number }
export type ReviewInput = Pick<VisitInput, 'visitedOn' | 'rating' | 'foodRating' | 'atmosphereRating' | 'serviceRating' | 'notes' | 'wouldReturn'>
export interface SharedReview extends ReviewInput, Point {
  attachments: Attachment[]
  id: number; senderId: number; senderName: string; recipientId: number | null; recipientName: string | null
  groupPlaceId: number | null; name: string; category: Category; categoryLabel: string; address: string
}
export interface GroupPlace extends Point { id: number; name: string; category: Category; categoryLabel: string; address: string; ratings: Ratings; reviews: SharedReview[] }
export interface Directions {
  distance: number
  duration: number
  coordinates: [number, number][]
  steps: { instruction: string; distance: number }[]
}
export const categories: Record<Category, string> = {
  BAR: 'Bar', RESTAURANT: 'Restaurante', CAFE: 'Café',
  NATURE: 'Naturaleza', CULTURE: 'Cultura', OTHER: 'Otro',
  SUPERMARKET: 'Supermercado', SHOP: 'Tienda', CINEMA: 'Cine', THEATRE: 'Teatro', HOTEL: 'Alojamiento', CUSTOM: 'Personalizada',
}
export function isCategory(value: string): value is Category { return Object.prototype.hasOwnProperty.call(categories, value) }
export function categoryValue(place: Pick<PlaceInput, 'category' | 'customCategoryId'>) {
  return place.category === 'CUSTOM' ? `CUSTOM:${place.customCategoryId}` : place.category
}
export const emptyAddress: AddressParts = { street: '', number: '', district: '', city: '', region: '', postalCode: '', country: '', extra: '' }
export function formatAddress(parts: AddressParts) {
  return [[parts.street.trim(), parts.number.trim()].filter(Boolean).join(' '), parts.district, parts.city, parts.region, parts.postalCode, parts.country, parts.extra]
    .map(value => value.trim()).filter(Boolean).join(', ')
}
export const ratingDimensions: Record<RatingDimension, string> = {
  overall: 'General', food: 'Comida', atmosphere: 'Sitio / ambiente', service: 'Personal / trato',
}
export const detailedRatings = [
  { field: 'foodRating', dimension: 'food' },
  { field: 'atmosphereRating', dimension: 'atmosphere' },
  { field: 'serviceRating', dimension: 'service' },
] as const
export function today() {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
