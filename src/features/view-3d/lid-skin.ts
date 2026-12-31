import { CanvasTexture, MeshStandardMaterial, SRGBColorSpace } from 'three'

import { createSurface } from '../../shared/lib/canvas.ts'
import type { Lid, Sticker } from '../../shared/lib/model.ts'
import { fillLogo, paintSticker } from '../../shared/lib/paint-lid.ts'
import type { Paint } from '../../shared/lib/paint-lid.ts'
import type { Placements } from '../../shared/lib/placements.ts'
import type { StickerArt } from '../../shared/lib/sticker-art.ts'
import { METAL } from './metal.ts'

const COLOR_WIDTH_PX = 2560
const RELIEF_WIDTH_PX = 1280
const LOGO_COLOR = '#38383d'
// WARNING: three reads roughness from green and metalness from blue.
const finishOf = ({ roughness, metalness }: { roughness: number; metalness: number }) =>
  `rgb(0 ${Math.round(roughness * 255)} ${Math.round(metalness * 255)})`
const METAL_FINISH = finishOf(METAL)
const LOGO_FINISH = finishOf({ roughness: 0.2, metalness: 1 })
const STICKER_FINISH = 'rgb(0 105 0)'
const STICKER_THICKNESS = 'rgb(50 50 50)'

/** What is on the lid. */
export interface LidLook {
  readonly placements: Placements
  readonly stickers: ReadonlyArray<Sticker>
  /** Drawn over the stickers. `scale` is in pixels per centimetre. */
  readonly paintOver: ((paint: Paint, scale: number) => void) | null
  readonly artOf: (sticker: Sticker) => StickerArt | undefined
}

interface PlacedArt {
  placement: Placements[number]
  sticker: Sticker
  art: StickerArt
}

function placedArt({ placements, stickers, artOf }: LidLook): Array<PlacedArt> {
  const byId = new Map(stickers.map((sticker) => [sticker.id, sticker]))
  return placements.flatMap((placement) => {
    const sticker = byId.get(placement.stickerId)
    const art = sticker && artOf(sticker)
    return sticker && art ? [{ placement, sticker, art }] : []
  })
}

function stencil({ sprite, marginCm }: StickerArt, { widthCm }: Sticker, scale: number) {
  const shrink = Math.min(1, ((widthCm + marginCm * 2) * scale) / sprite.width)
  const { canvas, context } = createSurface(sprite.width * shrink, sprite.height * shrink)
  context.drawImage(sprite, 0, 0, canvas.width, canvas.height)
  context.globalCompositeOperation = 'source-in'
  return (color: string): StickerArt => {
    context.fillStyle = color
    context.fillRect(0, 0, canvas.width, canvas.height)
    return { sprite: canvas, marginCm }
  }
}

/** The lid's surface: its colours, how shiny each part is, and how far the stickers stand out. */
export function createLidSkin(lid: Lid, limits: { textureSize: number; anisotropy: number }) {
  const layer = (widthPx: number) => {
    const width = Math.min(widthPx, limits.textureSize)
    const scale = width / lid.widthCm
    const { canvas, context } = createSurface(width, lid.heightCm * scale)
    context.scale(scale, scale)
    const texture = new CanvasTexture(canvas)
    texture.anisotropy = limits.anisotropy
    return { context, texture, scale }
  }
  const color = layer(COLOR_WIDTH_PX)
  const finish = layer(RELIEF_WIDTH_PX)
  const relief = layer(RELIEF_WIDTH_PX)
  color.texture.colorSpace = SRGBColorSpace
  const material = new MeshStandardMaterial({
    map: color.texture,
    metalnessMap: finish.texture,
    roughnessMap: finish.texture,
    metalness: 1,
    roughness: 1,
    bumpMap: relief.texture,
    bumpScale: 1.5,
  })
  const fill = (paint: Paint, style: string) => {
    paint.globalCompositeOperation = 'source-over'
    paint.fillStyle = style
    paint.fillRect(0, 0, lid.widthCm, lid.heightCm)
  }

  return {
    material,
    paint(look: LidLook) {
      fill(color.context, METAL.color)
      fill(finish.context, METAL_FINISH)
      fill(relief.context, '#000')
      fillLogo(color.context, lid.logo, LOGO_COLOR)
      fillLogo(finish.context, lid.logo, LOGO_FINISH)
      relief.context.globalCompositeOperation = 'lighter'
      for (const { placement, sticker, art } of placedArt(look)) {
        const tinted = stencil(art, sticker, finish.scale)
        paintSticker(color.context, placement, sticker, art)
        paintSticker(finish.context, placement, sticker, tinted(STICKER_FINISH))
        paintSticker(relief.context, placement, sticker, tinted(STICKER_THICKNESS))
      }
      look.paintOver?.(color.context, color.scale)
      for (const { texture } of [color, finish, relief]) {
        texture.needsUpdate = true
      }
    },
  }
}
