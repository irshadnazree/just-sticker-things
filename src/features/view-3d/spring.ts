const PULL = 9.5
const CLOSE_ENOUGH = 0.0015

export interface Spring {
  readonly value: number
  /** Per second. */
  readonly velocity: number
}

/** Moves towards `target` without passing it from rest, and keeps its speed when the target changes. */
export function stepSpring({ value, velocity }: Spring, target: number, seconds: number): Spring {
  const away = value - target
  const push = velocity + PULL * away
  const fade = Math.exp(-PULL * seconds)
  const next = {
    value: target + (away + push * seconds) * fade,
    velocity: (velocity - PULL * push * seconds) * fade,
  }
  const isThere =
    Math.abs(next.value - target) < CLOSE_ENOUGH && Math.abs(next.velocity) < CLOSE_ENOUGH * PULL
  return isThere ? { value: target, velocity: 0 } : next
}
