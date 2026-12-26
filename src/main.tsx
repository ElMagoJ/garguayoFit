import './pwa/install'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/atkinson-hyperlegible-next'
import './styles/global.css'
import App from './App.tsx'
import { cacheVideos } from './pwa/offlineMedia'
import { keepFieldVisible } from './keyboard'
import { startSync } from './sync/startSync'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

keepFieldVisible()

window.addEventListener('load', () => setTimeout(cacheVideos, 3000))

// Envío de entrenos al dashboard (solo si Firebase está configurado y este móvil tiene su enlace personal).
startSync()
