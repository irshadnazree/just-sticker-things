import { EmptyState, Surface } from '@irshadnazree/just-things-ui'

export function Home() {
  return (
    <Surface variant="dashed">
      <EmptyState
        titleAs="h1"
        title="No sticker tools yet"
        description="There is nothing to do here yet."
      />
    </Surface>
  )
}
