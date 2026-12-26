import { Copy, Download, ExternalLink } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { chromeIntentUrl, personalUrl, promptInstall, useInstallState } from './install'

/**
 * Tarjeta de instalación. `compact` se puede cerrar ("Ahora no") hasta la próxima vez que se abra.
 */
export function InstallCard({ dismissible = false }: { dismissible?: boolean }) {
  const state = useInstallState()
  const [hidden, setHidden] = useState(() => dismissible && sessionStorage.getItem('garguayofit:install-dismissed') === '1')
  const [copied, setCopied] = useState(false)
  const url = useLiveQuery(personalUrl) ?? location.href

  if (hidden || state === 'installed' || state === 'unavailable') return null

  const dismiss = dismissible && (
    <button
      type="button"
      className="link-btn install__later"
      onClick={() => {
        sessionStorage.setItem('garguayofit:install-dismissed', '1')
        setHidden(true)
      }}
    >
      Ahora no
    </button>
  )

  if (state === 'not-chrome') {
    return (
      <section className="install card install--warn" aria-labelledby="install-h">
        <h2 id="install-h" className="install__title">
          Ábrela en Chrome
        </h2>
        <p>Para tenerla como una app en el móvil, esta página tiene que estar abierta en Google Chrome.</p>
        <a className="btn btn--primary btn--block" href={chromeIntentUrl(url)}>
          <ExternalLink size={26} strokeWidth={2.5} aria-hidden />
          Abrir en Chrome
        </a>
        <button
          type="button"
          className="btn btn--quiet btn--block"
          onClick={async () => {
            await navigator.clipboard?.writeText(url)
            setCopied(true)
          }}
        >
          <Copy size={24} strokeWidth={2.5} aria-hidden />
          {copied ? 'Enlace copiado' : 'Copiar el enlace'}
        </button>
        {dismiss}
      </section>
    )
  }

  return (
    <section className="install card" aria-labelledby="install-h">
      <h2 id="install-h" className="install__title">
        Ponla en tu móvil como una app
      </h2>
      <p>Así se abre con un toque desde la pantalla de inicio y funciona sin internet.</p>
      <button type="button" className="btn btn--primary btn--block btn--xl" onClick={promptInstall}>
        <Download size={30} strokeWidth={2.5} aria-hidden />
        Instalar app
      </button>
      {dismiss}
    </section>
  )
}
