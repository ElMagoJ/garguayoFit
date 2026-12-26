import { TriangleAlert } from 'lucide-react'
import { Component, useEffect, useState, type ReactNode } from 'react'

/** Fallos del almacén del móvil (sin espacio, base de datos que no abre). Los de red no entran aquí. */
const STORAGE_ERROR = /Quota|Database|OpenFailed|Abort|Transaction|InvalidState|MissingAPI|UnknownError/

function Notice({ title }: { title: string }) {
  return (
    <div className="trouble card" role="alert">
      <p className="trouble__title">
        <TriangleAlert size={28} aria-hidden /> {title}
      </p>
      <p>Puede que al móvil le falte espacio. Borra algo que no uses y vuelve a intentarlo. Lo que ya estaba guardado sigue ahí.</p>
      <button type="button" className="btn btn--primary btn--block" onClick={() => location.reload()}>
        Volver a intentarlo
      </button>
    </div>
  )
}

/** Si no se puede guardar, se dice: antes los botones no hacían nada y no se sabía por qué. */
export function StorageAlert() {
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const onReject = (e: PromiseRejectionEvent) => {
      if (STORAGE_ERROR.test(String((e.reason as { name?: unknown } | null)?.name))) setFailed(true)
    }
    window.addEventListener('unhandledrejection', onReject)
    return () => window.removeEventListener('unhandledrejection', onReject)
  }, [])
  return failed ? <Notice title="No se ha podido guardar" /> : null
}

/** Un fallo al pintar enseña un mensaje con salida, no una pantalla en blanco. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? <Notice title="Algo ha fallado" /> : this.props.children
  }
}
