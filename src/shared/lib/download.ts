const KEEP_URL_MS = 60_000

/** Hands a file to the browser's downloads. Safari still reads it after this returns, so its URL lives on for a minute. */
export function download(file: Blob, name: string) {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), KEEP_URL_MS)
}
