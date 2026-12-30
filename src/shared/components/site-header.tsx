import { AppHeader, ThemeToggle } from '@irshadnazree/just-things-ui'

export function SiteHeader() {
  return (
    <AppHeader
      className="topbar"
      app="sticker"
      homeHref="/"
      badge="Stays in this browser"
      actions={<ThemeToggle />}
    />
  )
}
