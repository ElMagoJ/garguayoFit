/** "Instalar en el PC": el panel como app de escritorio (Chrome o Edge), con su icono y su ventana. */
import { useEffect, useState } from 'react'

interface InstallPrompt extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export function InstallButton() {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null)
  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault()
      setPrompt(e as InstallPrompt)
    }
    const onInstalled = () => setPrompt(null)
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])
  if (!prompt) return null
  return (
    <button
      type="button"
      className="btn btn--primary btn--small"
      title="Crea el icono del panel en el escritorio y la barra de tareas"
      onClick={async () => {
        await prompt.prompt()
        if ((await prompt.userChoice).outcome === 'accepted') setPrompt(null)
      }}
    >
      Instalar en el PC
    </button>
  )
}
