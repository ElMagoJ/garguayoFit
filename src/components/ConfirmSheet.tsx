import { useEffect, useId, useRef } from 'react'

interface Props {
  open: boolean
  title: string
  body?: string
  confirmLabel: string
  cancelLabel: string
  danger?: boolean
  /** Destaca "cancelar" (la opción segura) en lugar de confirmar. */
  safeFirst?: boolean
  onConfirm: () => void
  onCancel: () => void
}

/** Pregunta de confirmación como hoja inferior (nativa: <dialog>). */
export function ConfirmSheet({ open, title, body, confirmLabel, cancelLabel, danger, safeFirst, onConfirm, onCancel }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  return (
    <dialog ref={ref} className="sheet" aria-labelledby={id} onCancel={(e) => (e.preventDefault(), onCancel())} onClick={(e) => e.target === ref.current && onCancel()}>
      <div className="sheet__body">
        <h2 id={id} className="sheet__title">{title}</h2>
        {body && <p className="sheet__text">{body}</p>}
        <div className="sheet__actions">
          {safeFirst ? (
            <>
              <button type="button" className="btn btn--primary btn--block" onClick={onCancel}>
                {cancelLabel}
              </button>
              <button type="button" className="btn btn--quiet btn--block" onClick={onConfirm}>
                {confirmLabel}
              </button>
            </>
          ) : (
            <>
              <button type="button" className={`btn btn--block ${danger ? 'btn--danger' : 'btn--primary'}`} onClick={onConfirm}>
                {confirmLabel}
              </button>
              <button type="button" className="btn btn--quiet btn--block" onClick={onCancel}>
                {cancelLabel}
              </button>
            </>
          )}
        </div>
      </div>
    </dialog>
  )
}
