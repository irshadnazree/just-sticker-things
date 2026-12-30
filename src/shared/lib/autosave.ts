/**
 * Saves the newest value whenever one is requested, one save at a time. Values that arrive during
 * a save replace each other, so only the last is written next.
 */
export function createAutosave<T>(
  save: (value: T) => Promise<void>,
  onSettled: (error: unknown) => void,
): (value: T) => Promise<void> {
  let waiting: { value: T } | null = null
  let running: Promise<void> | null = null

  const drain = async () => {
    while (waiting) {
      const { value } = waiting
      waiting = null
      try {
        await save(value)
        onSettled(null)
      } catch (error) {
        onSettled(error)
      }
    }
    running = null
  }

  return (value) => {
    waiting = { value }
    running ??= drain()
    return running
  }
}
