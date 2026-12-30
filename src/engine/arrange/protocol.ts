import type { Placements } from '../../shared/lib/placements.ts'
import type { ArrangeRequest, Arranged } from './arrange.ts'

export interface ArrangeJob {
  readonly job: number
  readonly request: ArrangeRequest
}

export type ArrangeReply = { readonly job: number } & (
  | { readonly kind: 'progress'; readonly placements: Placements; readonly done: number }
  | { readonly kind: 'finished'; readonly result: Arranged }
  | { readonly kind: 'failed'; readonly reason: string }
)
