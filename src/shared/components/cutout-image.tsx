import { useCallback } from 'react'

/** Shows a picture held in memory. Decorative: the sticker's name is always beside it. */
export function CutoutImage({ cutout, className }: { cutout: Blob; className?: string }) {
  const show = useCallback(
    (image: HTMLImageElement) => {
      const url = URL.createObjectURL(cutout)
      image.src = url
      return () => URL.revokeObjectURL(url)
    },
    [cutout],
  )
  return <img ref={show} alt="" className={className} draggable={false} />
}
