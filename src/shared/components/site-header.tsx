import { AppHeader, ThemeToggle } from '@irshadnazree/just-things-ui'

export function SiteHeader() {
  return <AppHeader app="sticker" homeHref="/" actions={<ThemeToggle />} />
}
