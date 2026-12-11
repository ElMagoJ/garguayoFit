import { RefreshCw } from 'lucide-react'
import { useRegisterSW } from 'virtual:pwa-register/react'

const HOUR = 60 * 60 * 1000

/** Aviso de versión nueva. La actualización solo se aplica cuando la persona pulsa el botón. */
export function UpdateBanner() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      // Buscar versión nueva cada hora y al volver a la app.
      if (!registration) return
      setInterval(() => navigator.onLine && registration.update(), HOUR)
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && navigator.onLine && registration.update())
    },
  })

  if (!needRefresh) return null
  return (
    <div className="update" role="alert">
      <p className="update__text">Hay una versión nueva</p>
      <button type="button" className="btn btn--primary btn--block" onClick={() => updateServiceWorker(true)}>
        <RefreshCw size={26} strokeWidth={2.5} aria-hidden />
        Actualizar
      </button>
    </div>
  )
}
