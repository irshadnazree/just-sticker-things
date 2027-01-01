import { AppHeader, ThemeToggle } from '@irshadnazree/just-things-ui'

export function SiteHeader({ badge = 'Stays in this browser' }: { badge?: string }) {
  return (
    <AppHeader
      className="topbar"
      app="sticker"
      homeHref="/"
      badge={badge}
      actions={<ThemeToggle />}
    />
  )
}
