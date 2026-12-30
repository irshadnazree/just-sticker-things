import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { App } from './app.tsx'
import { NotFound } from './features/not-found/not-found.tsx'

import '@irshadnazree/just-things-ui/styles.css'
import './index.css'

const root = document.getElementById('root')

if (!root) {
  throw new Error('Missing #root element')
}

createRoot(root).render(
  <StrictMode>{window.location.pathname === '/' ? <App /> : <NotFound />}</StrictMode>,
)
