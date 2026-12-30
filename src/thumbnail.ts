/** Pide la miniatura de un adjunto; las vistas previas locales van tal cual. */
export function thumbnail(url: string, width: number): string {
  return url.includes('/api/attachments/') ? `${url}?w=${width}` : url
}
