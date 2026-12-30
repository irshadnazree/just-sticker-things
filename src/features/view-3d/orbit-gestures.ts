import type { LaptopScene } from './scene.ts'

const TURN_PER_PX = 0.008
const WHEEL_ZOOM_RATE = 0.004
const MAX_WHEEL_DELTA = 60

const TURN_KEYS = new Map<string, readonly [yaw: number, pitch: number]>([
  ['ArrowLeft', [0.12, 0]],
  ['ArrowRight', [-0.12, 0]],
  ['ArrowUp', [0, -0.1]],
  ['ArrowDown', [0, 0.1]],
])
const ZOOM_KEYS = new Map([
  ['+', 0.9],
  ['=', 0.9],
  ['-', 1.1],
])

/** Turns the laptop by dragging and the arrow keys, and zooms by pinch, wheel, plus and minus. */
export function followGestures(host: HTMLElement, scene: LaptopScene): () => void {
  const pointers = new Map<number, { x: number; y: number }>()
  const listening = new AbortController()
  const { signal } = listening

  const spread = () => {
    const [first, second] = [...pointers.values()]
    return second ? Math.hypot(first.x - second.x, first.y - second.y) : 0
  }
  const release = (event: PointerEvent) => pointers.delete(event.pointerId)

  host.addEventListener(
    'pointerdown',
    (event) => {
      if (event.button === 0) {
        pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
        host.setPointerCapture(event.pointerId)
      }
    },
    { signal },
  )
  host.addEventListener(
    'pointermove',
    (event) => {
      const last = pointers.get(event.pointerId)
      if (!last) {
        return
      }
      const before = spread()
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
      if (pointers.size === 1) {
        scene.turn((last.x - event.clientX) * TURN_PER_PX, (event.clientY - last.y) * TURN_PER_PX)
      } else if (before > 0 && spread() > 0) {
        scene.zoom(before / spread())
      }
    },
    { signal },
  )
  host.addEventListener('pointerup', release, { signal })
  host.addEventListener('pointercancel', release, { signal })
  host.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault()
      const delta = Math.max(-MAX_WHEEL_DELTA, Math.min(MAX_WHEEL_DELTA, event.deltaY))
      scene.zoom(Math.exp(delta * WHEEL_ZOOM_RATE))
    },
    { signal, passive: false },
  )
  host.addEventListener(
    'keydown',
    (event) => {
      if (event.metaKey || event.ctrlKey || event.altKey) {
        return
      }
      const turn = TURN_KEYS.get(event.key)
      const zoom = ZOOM_KEYS.get(event.key)
      if (turn) {
        event.preventDefault()
        scene.turn(...turn)
      } else if (zoom) {
        scene.zoom(zoom)
      }
    },
    { signal },
  )
  return () => listening.abort()
}
