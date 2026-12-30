import { EmptyState, Surface } from '@irshadnazree/just-things-ui'

import { SiteHeader } from '../../shared/components/site-header.tsx'

export function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className="single">
        <Surface>
          <EmptyState
            titleAs="h1"
            title="Page not found"
            description="This page does not exist."
            actions={
              <a className="jt-link" href="/">
                Go to the home page
              </a>
            }
          />
        </Surface>
      </main>
    </>
  )
}
