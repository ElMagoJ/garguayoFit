import { useEffect, useRef, type ReactNode } from 'react'

/**
 * Ventana del panel, con el <dialog> nativo: Escape la cierra, el tabulador no se sale de ella y, al
 * cerrarla, el foco vuelve al botón que la abrió.
 */
export function Modal({ labelledBy, wide = false, locked = false, onClose, children }: { labelledBy: string; wide?: boolean; /** No se puede cerrar ahora (se está subiendo algo). */ locked?: boolean; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    const opener = document.activeElement
    if (!d.open) d.showModal()
    return () => {
      d.close()
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className="modal"
      aria-labelledby={labelledBy}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        e.preventDefault()
        if (!locked) onClose()
      }}
      onCancel={(e) => e.preventDefault()}
    >
      <div className={`modal__box${wide ? ' modal__box--wide' : ''}`}>{children}</div>
    </dialog>
  )
}
