import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

import type { Face } from './shapes.ts'
import { flat, inset, upperEdge, wall } from './shapes.ts'

const ROW_CM = 1.847
const GAP_CM = 0.22
const MARGIN_CM = 0.21
const KEY_CORNER_STEPS = 4
const KEY_EDGE_CM = 0.035
const LEGEND = '#d9d9de'
const KEY_COLOR = '#0d0d0f'

export const KEYBOARD: Face & { readonly topCm: number } = {
  widthCm: 27.96,
  heightCm: ROW_CM * 6 + MARGIN_CM * 2,
  radiusCm: 0.42,
  topCm: 1.63,
}

type Cap = readonly [label: string, width: number]

interface Key {
  readonly label: string
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

const letters = (row: string): Array<Cap> => Array.from(row, (label) => [label, 1])

const ROWS: ReadonlyArray<ReadonlyArray<Cap>> = [
  [['esc', 1.5], ...Array.from({ length: 12 }, (_, index): Cap => [`F${index + 1}`, 1]), ['', 1]],
  [...letters('`1234567890-='), ['delete', 1.5]],
  [['tab', 1.5], ...letters('QWERTYUIOP[]\\')],
  [['caps lock', 1.75], ...letters("ASDFGHJKL;'"), ['return', 1.75]],
  [['shift', 2.25], ...letters('ZXCVBNM,./'), ['shift', 2.25]],
]
const LAST_ROW: ReadonlyArray<Cap> = [
  ['fn', 1],
  ['control', 1],
  ['option', 1],
  ['command', 1.25],
  ['', 5],
  ['command', 1.25],
  ['option', 1],
]
const ARROWS = 3

function rowOfKeys(caps: ReadonlyArray<Cap>, y: number, unit: number): Array<Key> {
  let left = MARGIN_CM
  return caps.map(([label, width]) => {
    const x = left + GAP_CM / 2
    left += width * unit
    return { label, x, y, width: width * unit - GAP_CM, height: ROW_CM - GAP_CM }
  })
}

function layOutKeys(): Array<Key> {
  const room = KEYBOARD.widthCm - MARGIN_CM * 2
  const unitOf = (caps: ReadonlyArray<Cap>, spare = 0) =>
    room / caps.reduce((total, [, width]) => total + width, spare)
  const topOf = (row: number) => MARGIN_CM + GAP_CM / 2 + row * ROW_CM
  const unit = unitOf(LAST_ROW, ARROWS)
  const top = topOf(ROWS.length)
  const keys = [
    ...ROWS.flatMap((caps, row) => rowOfKeys(caps, topOf(row), unitOf(caps))),
    ...rowOfKeys(LAST_ROW, top, unit),
  ]
  const height = (ROW_CM - GAP_CM) / 2 - 0.02
  const bottom = top + ROW_CM - GAP_CM - height
  const arrow = (label: string, column: number, y: number): Key => ({
    label,
    x: KEYBOARD.widthCm - MARGIN_CM - unit * (ARROWS - column) + GAP_CM / 2,
    y,
    width: unit - GAP_CM,
    height,
  })
  return [
    ...keys,
    arrow('◂', 0, bottom),
    arrow('▴', 1, top),
    arrow('▾', 1, bottom),
    arrow('▸', 2, bottom),
  ]
}

const KEYS = layOutKeys()

/** Paints the keys' legends. The keyboard's top left corner must be at 0, 0, in centimetres. */
export function paintKeys(context: OffscreenCanvasRenderingContext2D) {
  context.fillStyle = KEY_COLOR
  context.fillRect(0, 0, KEYBOARD.widthCm, KEYBOARD.heightCm)
  context.fillStyle = LEGEND
  for (const { label, x, y, width, height } of KEYS) {
    const isWord = label.length > 3
    context.font = `500 ${isWord ? 0.3 : label.length > 1 ? 0.34 : 0.58}px system-ui, sans-serif`
    if (!isWord) {
      context.textAlign = 'center'
      context.textBaseline = 'middle'
      context.fillText(label, x + width / 2, y + height / 2)
    } else {
      const isOnRight = x > KEYBOARD.widthCm / 2
      context.textAlign = isOnRight ? 'right' : 'left'
      context.textBaseline = 'alphabetic'
      context.fillText(label, isOnRight ? x + width - 0.2 : x + 0.2, y + height - 0.24)
    }
  }
}

/** Every key as one shape, standing on z 0, with the middle of the keyboard at 0, `yCm`. */
export function createKeys(heightCm: number, yCm: number) {
  const parts = KEYS.flatMap(({ x, y, width, height }) => {
    const key: Face = { widthCm: width, heightCm: height, radiusCm: 0.17 }
    const at = {
      xCm: x + width / 2 - KEYBOARD.widthCm / 2,
      yCm: yCm + KEYBOARD.heightCm / 2 - y - height / 2,
      cornerSteps: KEY_CORNER_STEPS,
    }
    const top = flat(inset(key, KEY_EDGE_CM), at)
    top.translate(0, 0, heightCm)
    return [wall(key, [[0, 0], ...upperEdge(KEY_EDGE_CM, heightCm)], at), top]
  })
  const keys = mergeGeometries(parts)
  for (const part of parts) {
    part.dispose()
  }
  return keys
}
