import type { Placements } from '../../shared/lib/placements.ts'
import type { ArrangeRequest, Arranged } from './arrange.ts'
import type { ArrangeJob, ArrangeReply } from './protocol.ts'

/** Arranges stickers. Rejects when arranging can't run or breaks. */
export type Arrange = (
  request: ArrangeRequest,
  onProgress: (placements: Placements, done: number) => void,
) => Promise<Arranged>

/** Arranges in a worker, which starts with the first request and starts over after a failure. */
export function createWorkerArrange(): Arrange {
  let worker: Worker | null = null
  let jobs = 0

  return (request, onProgress) => {
    const current = (worker ??= new Worker(new URL('./arrange.worker.ts', import.meta.url), {
      type: 'module',
    }))
    const job = ++jobs
    return new Promise((resolve, reject) => {
      const listening = new AbortController()
      const fail = (reason: string) => {
        listening.abort()
        current.terminate()
        worker = null
        reject(new Error(reason))
      }
      const onMessage = ({ data }: MessageEvent<ArrangeReply>) => {
        if (data.job !== job) {
          return
        }
        if (data.kind === 'progress') {
          onProgress(data.placements, data.done)
        } else if (data.kind === 'finished') {
          listening.abort()
          resolve(data.result)
        } else {
          fail(data.reason)
        }
      }
      const { signal } = listening
      current.addEventListener('message', onMessage, { signal })
      current.addEventListener('error', ({ message }) => fail(message), { signal })
      const message: ArrangeJob = { job, request }
      current.postMessage(message)
    })
  }
}
