import { Button, Glass, Progress } from '@irshadnazree/just-things-ui'

import { usePlanner } from './store.ts'
import type { SaveProblem } from './store.ts'

const SAVE_PROBLEMS: Record<SaveProblem, string> = {
  full: "This browser's storage is full, so your last change isn't saved. Delete stickers you don't need, and keep this tab open until this message goes away.",
  failed: "Your last change isn't saved. Keep this tab open; the next change tries again.",
  'newer-data':
    'Your stickers were saved by a newer version of this page. Reload to get it. Nothing you do now is saved.',
  unreadable:
    "This browser isn't letting the page store anything, so nothing you do now is saved. Private windows often do this.",
}

function useSummary(): string {
  const total = usePlanner((state) => state.stickers.length)
  const onLid = usePlanner((state) => state.history.present.placements.length)
  return total === 0 ? 'No stickers yet.' : `${onLid} on the lid, ${total - onLid} in the tray.`
}

export function StatusBar() {
  const note = usePlanner((state) => state.note)
  const saveProblem = usePlanner((state) => state.saveProblem)
  const summary = useSummary()
  const arranging = usePlanner((state) => state.arranging)
  const hasStickers = usePlanner((state) => state.stickers.length > 0)
  return (
    <Glass level="chrome" className="run-bar">
      {saveProblem && (
        <p className="error-text status-text" role="alert">
          {SAVE_PROBLEMS[saveProblem]}
        </p>
      )}
      <div className="status-row">
        <p className="status-text jt-muted" role="status">
          {arranging === null ? note || summary : 'Arranging…'}
        </p>
      </div>
      <Progress
        className="arrange-progress"
        data-idle={arranging === null || undefined}
        aria-label="Arranging"
        aria-hidden={arranging === null}
        value={(arranging ?? 0) * 100}
      />
      <div className="run-actions">
        <Button
          variant="primary"
          className="arrange"
          disabled={!hasStickers || arranging !== null}
          onClick={() => void usePlanner.getState().arrangeAll()}
        >
          Auto-arrange
        </Button>
        <Button
          className="open-settings"
          onClick={() => usePlanner.getState().setSettingsOpen(true)}
        >
          Settings
        </Button>
      </div>
    </Glass>
  )
}
