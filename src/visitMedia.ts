export function attachmentData(part: string, input: unknown, form: FormData): FormData | undefined {
  const photos = form.getAll('photos').filter((value): value is File => value instanceof File && value.name !== '')
  const receipts = form.getAll('receipts').filter((value): value is File => value instanceof File && value.name !== '')
  if (!photos.length && !receipts.length) return undefined
  const body = new FormData()
  body.append(part, new Blob([JSON.stringify(input)], { type: 'application/json' }))
  photos.forEach(file => body.append('photos', file)); receipts.forEach(file => body.append('receipts', file))
  return body
}
