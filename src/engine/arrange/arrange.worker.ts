import { arrange } from './arrange.ts'
import type { ArrangeJob, ArrangeReply } from './protocol.ts'

const FRAME_MS = 50

const reply = (message: ArrangeReply) => self.postMessage(message)

self.addEventListener('message', ({ data: { job, request } }: MessageEvent<ArrangeJob>) => {
  let shownAt = 0
  try {
    const result = arrange(request, {
      random: Math.random,
      now: () => performance.now(),
      onProgress: (placements, done) => {
        if (performance.now() - shownAt >= FRAME_MS) {
          shownAt = performance.now()
          reply({ job, kind: 'progress', placements, done })
        }
      },
    })
    reply({ job, kind: 'finished', result })
  } catch (error) {
    reply({ job, kind: 'failed', reason: String(error) })
  }
})
