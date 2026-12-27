import type { User } from './models'
import i18n from './i18n'

let csrf: { token: string; headerName: string } | null = null
export class ApiError extends Error {
  readonly status: number
  constructor(message: string, status: number) { super(message); this.status = status }
}
export async function refreshCsrf() {
  const response = await fetch('/api/auth/csrf', { credentials: 'same-origin' })
  if (!response.ok) throw new ApiError('No se pudo conectar con el servidor', response.status)
  csrf = await response.json()
}
async function request(path: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<Response> {
  if (method !== 'GET' && !csrf) await refreshCsrf()
  const headers: Record<string, string> = {}
  if (csrf && method !== 'GET') headers[csrf.headerName] = csrf.token
  if (body !== undefined && !(body instanceof FormData)) headers['Content-Type'] = 'application/json'
  const response = await fetch(`/api${path}`, {
    method, headers, credentials: 'same-origin', signal,
    body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
  })
  // The session was closed from another device or by the administrator: back to the sign-in screen.
  if (response.status === 401 && path !== '/auth/me') window.location.reload()
  if (!response.ok) {
    const type = response.headers.get('content-type') ?? ''
    const error = type.includes('json') ? await response.json() as { message?: string } : null
    throw new ApiError(error?.message ?? i18n.t('Error del servidor ({{status}})', { status: response.status }), response.status)
  }
  return response
}
export async function api<T>(path: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await request(path, method, body, signal)
  return response.status === 204 ? undefined as T : response.json() as Promise<T>
}
export async function apiBlob(path: string): Promise<Blob> {
  const response = await request(path)
  if (!(response.headers.get('content-type') ?? '').includes('application/zip')) throw new ApiError('No se pudo descargar la copia ZIP', response.status)
  return response.blob()
}
export async function login(identifier: string, password: string): Promise<User> {
  await refreshCsrf()
  const response = await fetch('/api/auth/login', {
    method: 'POST', credentials: 'same-origin',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', [csrf!.headerName]: csrf!.token },
    body: new URLSearchParams({ email: identifier.trim(), password }),
  })
  if (!response.ok) {
    throw new ApiError(response.status === 401 ? 'Usuario o contraseña incorrectos' : response.status === 429 ? 'Demasiados intentos. Espera unos minutos' : 'No se pudo iniciar sesión', response.status)
  }
  await refreshCsrf()
  return api<User>('/auth/me')
}
export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Ha ocurrido un error inesperado'
}
