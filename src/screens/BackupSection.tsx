import { ArchiveRestore, Save, ShieldCheck } from 'lucide-react'
import { useRef, useState } from 'react'
import { ConfirmSheet } from '../components/ConfirmSheet'
import { BackupError, parseBackup, restoreBackup, saveBackup, type Backup } from '../db/backup'
import { longDate } from '../logic/dates'

export function BackupSection({ restored = false, onRestored }: { restored?: boolean; onRestored: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<Backup | null>(null)
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)

  return (
    <section className="settings__group" aria-labelledby="backup-h">
      <h2 id="backup-h" className="settings__h">
        <ShieldCheck size={26} aria-hidden /> Copia de seguridad
      </h2>
      <p className="settings__note">La copia lleva todo lo que has apuntado en este móvil. Guarda una de vez en cuando, por si se rompe o lo cambias.</p>
      <button
        type="button"
        className="btn btn--primary btn--block"
        onClick={async () => {
          setMsg(null)
          const r = await saveBackup()
          if (r === 'shared') setMsg({ kind: 'ok', text: 'Copia enviada.' })
          if (r === 'downloaded') setMsg({ kind: 'ok', text: 'Copia guardada en la carpeta Descargas.' })
        }}
      >
        <Save size={26} strokeWidth={2.5} aria-hidden />
        Guardar copia
      </button>
      <button type="button" className="btn btn--quiet btn--block" onClick={() => input.current?.click()}>
        <ArchiveRestore size={26} strokeWidth={2.5} aria-hidden />
        Recuperar copia
      </button>
      <input
        ref={input}
        type="file"
        accept="application/json,.json"
        className="visually-hidden"
        tabIndex={-1}
        aria-hidden
        onChange={async (e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (!file) return
          try {
            setPending(parseBackup(await file.text()))
            setMsg(null)
          } catch (err) {
            setMsg({ kind: 'error', text: err instanceof BackupError ? err.message : 'No se pudo leer el archivo.' })
          }
        }}
      />
      {restored && !msg && (
        <p className="notice notice--info" role="status">
          Copia recuperada.
        </p>
      )}
      {msg && (
        <p className={`notice ${msg.kind === 'ok' ? 'notice--info' : 'notice--warn'}`} role="status">
          {msg.text}
        </p>
      )}
      <ConfirmSheet
        open={pending !== null}
        title="¿Recuperar esta copia?"
        body={
          pending
            ? `${pending.exportedAt ? `Es del ${longDate(Date.parse(pending.exportedAt)).toLowerCase()} y tiene` : 'Tiene'} ${pending.sessions.length} ${pending.sessions.length === 1 ? 'entreno' : 'entrenos'}. Lo que hay ahora en este móvil se sustituye por la copia.`
            : ''
        }
        confirmLabel="Sí, recuperar"
        cancelLabel="No, dejarlo como está"
        danger
        onCancel={() => setPending(null)}
        onConfirm={async () => {
          try {
            await restoreBackup(pending!)
            onRestored()
          } catch {
            // La restauración es todo o nada: si falla, lo que había sigue igual.
            setMsg({ kind: 'error', text: 'No se ha podido recuperar la copia. Lo que tenías en este móvil sigue igual.' })
          }
          setPending(null)
        }}
      />
    </section>
  )
}
