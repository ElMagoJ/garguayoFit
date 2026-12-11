import { ChevronLeft } from 'lucide-react'

/** Botón "Volver" con texto: un icono suelto no basta para quien no usa apps a diario. */
export function BackBar({ onBack }: { onBack: () => void }) {
  return (
    <header className="topbar">
      <button type="button" className="btn btn--quiet backbar__btn" onClick={onBack}>
        <ChevronLeft size={30} strokeWidth={2.75} aria-hidden />
        Volver
      </button>
    </header>
  )
}
