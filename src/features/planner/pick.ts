import type { Sticker } from '../../shared/lib/model.ts'

function shuffled<T>(items: ReadonlyArray<T>, random: () => number): Array<T> {
  return items
    .map((item) => ({ item, at: random() }))
    .toSorted((a, b) => a.at - b.at)
    .map(({ item }) => item)
}

export interface Picking {
  readonly count: number
  /** Always picked, even when there are more of them than `count`. */
  readonly pinned: ReadonlySet<string>
  /** Whether to pick whole groups where they fit, starting with those of pinned stickers. */
  readonly groupsTogether: boolean
  /** Returns numbers from 0 up to but not including 1. */
  readonly random: () => number
}

/** Picks a random mix of stickers. */
export function pickStickers(
  stickers: ReadonlyArray<Sticker>,
  { count, pinned, groupsTogether, random }: Picking,
): Array<Sticker> {
  const picked = stickers.filter(({ id }) => pinned.has(id))
  const rest = stickers.filter(({ id }) => !pinned.has(id))
  const unitOf = ({ id, groupId }: Sticker) => (groupsTogether && groupId) || id
  const wanted = new Set(picked.map(unitOf))
  const units = shuffled([...new Set(rest.map(unitOf))], random)
    .toSorted((a, b) => Number(wanted.has(b)) - Number(wanted.has(a)))
    .map((unit) =>
      shuffled(
        rest.filter((sticker) => unitOf(sticker) === unit),
        random,
      ),
    )
  const tooBig: Array<Sticker> = []
  for (const unit of units) {
    const fits = picked.length + unit.length <= count
    ;(fits ? picked : tooBig).push(...unit)
  }
  return [...picked, ...tooBig.slice(0, Math.max(0, count - picked.length))]
}
