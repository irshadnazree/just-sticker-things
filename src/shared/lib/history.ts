export interface History<T> {
  readonly past: ReadonlyArray<T>
  readonly present: T
  readonly future: ReadonlyArray<T>
}

const MAX_STEPS = 80

export function startHistory<T>(present: T): History<T> {
  return { past: [], present, future: [] }
}

export function record<T>(history: History<T>, next: T): History<T> {
  return { past: [...history.past, history.present].slice(-MAX_STEPS), present: next, future: [] }
}

export function undo<T>(history: History<T>): History<T> {
  const previous = history.past.at(-1)
  if (previous === undefined) {
    return history
  }
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
  }
}

export function redo<T>(history: History<T>): History<T> {
  const [next, ...future] = history.future
  if (next === undefined) {
    return history
  }
  return { past: [...history.past, history.present], present: next, future }
}

/** Rewrites every step, for changes that undo must not bring back. */
export function rewrite<T>(history: History<T>, change: (value: T) => T): History<T> {
  return {
    past: history.past.map(change),
    present: change(history.present),
    future: history.future.map(change),
  }
}
