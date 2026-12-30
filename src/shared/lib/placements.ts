import type { Placement } from './model.ts'

export type Placements = ReadonlyArray<Placement>

export function findPlacement(placements: Placements, stickerId: string): Placement | undefined {
  return placements.find((placement) => placement.stickerId === stickerId)
}

/** When to stick a sticker on, counting from 1. The bottom one goes first. `null` when it isn't on the lid. */
export function stickNumber(placements: Placements, stickerId: string): number | null {
  const index = placements.findIndex((placement) => placement.stickerId === stickerId)
  return index < 0 ? null : index + 1
}

export function withoutSticker(placements: Placements, stickerId: string): Placements {
  return placements.some((placement) => placement.stickerId === stickerId)
    ? placements.filter((placement) => placement.stickerId !== stickerId)
    : placements
}

export function replacePlacement(placements: Placements, next: Placement): Placements {
  return placements.map((placement) => (placement.stickerId === next.stickerId ? next : placement))
}

/** Puts a sticker over all others, adding it when it isn't on the lid yet. */
export function onTop(placements: Placements, placement: Placement): Placements {
  return [...withoutSticker(placements, placement.stickerId), placement]
}

/** Puts a sticker under all others. */
export function atBottom(placements: Placements, placement: Placement): Placements {
  return [placement, ...withoutSticker(placements, placement.stickerId)]
}
