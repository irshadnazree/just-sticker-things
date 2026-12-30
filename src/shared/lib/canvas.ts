export function createSurface(width: number, height: number) {
  const canvas = new OffscreenCanvas(
    Math.max(1, Math.round(width)),
    Math.max(1, Math.round(height)),
  )
  const context = canvas.getContext('2d', { willReadFrequently: false })
  if (!context) {
    throw new Error('2D canvas is unavailable')
  }
  context.imageSmoothingQuality = 'high'
  return { canvas, context }
}
