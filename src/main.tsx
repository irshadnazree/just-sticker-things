import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { App } from './app.tsx'
import { NotFound } from './features/not-found/not-found.tsx'
import { SendPage } from './features/phone-link/send-page.tsx'

import '@irshadnazree/just-things-ui/styles.css'
import './index.css'

const root = document.getElementById('root')

if (!root) {
  throw new Error('Missing #root element')
}

const VIEWS = new Map([
  ['/', App],
  ['/send', SendPage],
])
const View = VIEWS.get(window.location.pathname) ?? NotFound

createRoot(root).render(
  <StrictMode>
    <View />
  </StrictMode>,
)
