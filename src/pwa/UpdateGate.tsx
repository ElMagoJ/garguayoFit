import { useEffect, useState, type ReactNode } from 'react'
import { RefreshCw } from 'lucide-react'
import { useRegisterSW } from 'virtual:pwa-register/react'

const HOUR = 60 * 60 * 1000
/** Si el cambio de versión no recarga solo en este tiempo, se recarga a mano: nunca se queda atascada. */
const RELOAD_AFTER = 5000

const isTyping = () => document.activeElement instanceof HTMLInputElement && !['checkbox', 'radio', 'file'].includes(document.activeElement.type)

/** ¿Se está escribiendo un número? Se espera a que termine (y se guarde) antes de tapar la app. */
function useTyping() {
  const [typing, setTyping] = useState(isTyping)
  useEffect(() => {
    let t = 0
    const onIn = () => {
      clearTimeout(t)
      setTyping(isTyping())
    }
    const onOut = () => {
      clearTimeout(t)
      t = window.setTimeout(() => setTyping(isTyping()), 600)
    }
    document.addEventListener('focusin', onIn)
    document.addEventListener('focusout', onOut)
    return () => {
      clearTimeout(t)
      document.removeEventListener('focusin', onIn)
      document.removeEventListener('focusout', onOut)
    }
  }, [])
  return typing
}

/**
 * Versión nueva = obligatoria: sustituye a la app hasta que se pulsa «Actualizar».
 * Solo sale cuando la versión ya está descargada, así que funciona aunque se vaya la conexión,
 * y lo que llevan de entreno ya está guardado en el móvil.
 */
export function UpdateGate({ children }: { children: ReactNode }) {
  const [updating, setUpdating] = useState(false)
  const typing = useTyping()
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      // Buscar versión nueva cada hora y al volver a la app.
      if (!registration) return
      const check = () => navigator.onLine && registration.update().catch(() => undefined)
      setInterval(check, HOUR)
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check())
    },
  })

  if (!needRefresh || (typing && !updating)) return children

  const update = () => {
    setUpdating(true)
    setTimeout(() => location.reload(), RELOAD_AFTER)
    updateServiceWorker(true).catch(() => location.reload())
  }

  return (
    <main className="update">
      <div className="update__body">
        <img src={`${import.meta.env.BASE_URL}icons/favicon.svg`} alt="" width={112} height={112} />
        <h1 className="update__title">Hay una versión nueva</h1>
        <p className="update__text">Actualiza para seguir. Tarda un momento y tus entrenos no se borran.</p>
      </div>
      <button type="button" className="btn btn--primary btn--block" disabled={updating} onClick={update}>
        <RefreshCw size={26} strokeWidth={2.5} aria-hidden />
        {updating ? 'Actualizando…' : 'Actualizar'}
      </button>
    </main>
  )
}
