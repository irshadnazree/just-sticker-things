import { Button } from '@irshadnazree/just-things-ui'

import { usePhoneLink } from './store.ts'

export function PhoneLinkButton() {
  const isOn = usePhoneLink((state) => state.link !== null)
  return (
    <Button onClick={() => void usePhoneLink.getState().openDialog()}>
      {isOn ? 'Show phone link' : 'Add from your phone'}
    </Button>
  )
}
