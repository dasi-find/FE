import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { App } from './app/App'
import './styles/global.css'
import './styles/auth.css'
import './styles/home.css'
import './styles/candidate.css'
import './styles/search.css'
import './styles/motion.css'

const rootElement = document.getElementById('root')

if (!rootElement) {
  throw new Error('Root element not found')
}

// Enable :active feedback on touch devices without blocking native scrolling.
rootElement.addEventListener('touchstart', () => {}, { passive: true })

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
