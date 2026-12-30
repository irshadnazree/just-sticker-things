import { EmptyState, Surface } from '@irshadnazree/just-things-ui'

export function NotFound() {
  return (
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
  )
}
