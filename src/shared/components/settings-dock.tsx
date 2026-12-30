import { Sheet, SheetContent, SheetTitle, Surface } from '@irshadnazree/just-things-ui'
import type { ReactNode } from 'react'

import { useIsPhone } from './use-media-query.ts'

interface SettingsDockProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Sits at the bottom of the card on wide screens and sticks to the bottom of the page on phones. */
  footer: ReactNode
  children: ReactNode
}

/** Settings in a card beside the work area on wide screens, and in a right-hand sheet on phones. */
export function SettingsDock({ open, onOpenChange, footer, children }: SettingsDockProps) {
  const isPhone = useIsPhone()
  if (isPhone) {
    return (
      <>
        <Sheet side="right" open={open} onOpenChange={onOpenChange}>
          <SheetContent className="settings-sheet">
            <SheetTitle>Settings</SheetTitle>
            <div className="settings">{children}</div>
          </SheetContent>
        </Sheet>
        {footer}
      </>
    )
  }
  return (
    <Surface render={<aside />} padding="none" className="sidebar" aria-label="Settings">
      <div className="settings">{children}</div>
      {footer}
    </Surface>
  )
}
