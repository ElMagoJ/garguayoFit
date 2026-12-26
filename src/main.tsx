import './pwa/install'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/atkinson-hyperlegible-next'
import './styles/global.css'
import App from './App.tsx'
import { cacheVideos } from './pwa/offlineMedia'
import { ignoreDoubleTaps } from './taps'
import { keepFieldVisible } from './keyboard'
import { ErrorBoundary, StorageAlert } from './components/Trouble'
import { startSync } from './sync/startSync'

// Al recargar con una pantalla encima, esa pantalla ya no está: su «atrás» no debe quedar pendiente.
if (history.state?.overlay) history.replaceState(null, '')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
    <StorageAlert />
  </StrictMode>,
)

ignoreDoubleTaps()
keepFieldVisible()

window.addEventListener('load', () => setTimeout(cacheVideos, 3000))

// Envío de entrenos al dashboard (solo si Firebase está configurado y este móvil tiene su enlace personal).
startSync()
