import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Spider-Man's app. It owns its screens, store and save key; LoveNexus/shared is common to every app.
import App from './spidey/App'
import './index.css'

// Ask the browser not to evict the save under storage pressure.
void navigator.storage?.persist?.()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
