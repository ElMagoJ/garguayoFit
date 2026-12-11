import './pwa/install'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/atkinson-hyperlegible-next'
import './styles/global.css'
import App from './App.tsx'
import { cacheVideos } from './pwa/offlineMedia'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

window.addEventListener('load', () => setTimeout(cacheVideos, 3000))
