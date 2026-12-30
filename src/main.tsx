import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { Home } from './features/home/home.tsx'
import { NotFound } from './features/not-found/not-found.tsx'
import { SiteHeader } from './shared/components/site-header.tsx'

import '@irshadnazree/just-things-ui/styles.css'
import './index.css'

const root = document.getElementById('root')

if (!root) {
  throw new Error('Missing #root element')
}

createRoot(root).render(
  <StrictMode>
    <SiteHeader />
    <main>{window.location.pathname === '/' ? <Home /> : <NotFound />}</main>
  </StrictMode>,
)
