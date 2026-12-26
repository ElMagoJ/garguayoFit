import { ChevronLeft } from 'lucide-react'
import { useEffect, useRef } from 'react'

/** Botón "Volver" con texto: un icono suelto no basta para quien no usa apps a diario. */
export function BackBar({ onBack }: { onBack: () => void }) {
  const btn = useRef<HTMLButtonElement>(null)
  // El foco entra en la pantalla que se abre y, al cerrarla, vuelve a donde estaba (lector de pantalla, teclado).
  useEffect(() => {
    const opener = document.activeElement
    btn.current?.focus({ preventScroll: true })
    return () => {
      const lost = !document.activeElement || document.activeElement === document.body
      if (lost && opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true })
    }
  }, [])
  return (
    <header className="topbar">
      <button ref={btn} type="button" className="btn btn--quiet backbar__btn" onClick={onBack}>
        <ChevronLeft size={30} strokeWidth={2.75} aria-hidden />
        Volver
      </button>
    </header>
  )
}
