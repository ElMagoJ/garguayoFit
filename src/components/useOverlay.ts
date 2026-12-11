import { useCallback, useEffect, useState } from 'react'

/**
 * Pantallas superpuestas (historial, vídeo, ajustes) que se cierran también con el
 * botón "atrás" de Android, en vez de salir de la app.
 */
export function useOverlay<T>() {
  const [overlay, setOverlay] = useState<T | null>(null)

  useEffect(() => {
    const onPop = () => setOverlay(null)
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const open = useCallback((next: T) => {
    if (history.state?.overlay) history.replaceState({ overlay: true }, '')
    else history.pushState({ overlay: true }, '')
    setOverlay(next)
  }, [])

  const close = useCallback(() => {
    if (history.state?.overlay) history.back()
    else setOverlay(null)
  }, [])

  return { overlay, open, close }
}
