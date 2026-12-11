/**
 * Instalación guiada. Se importa lo primero en main.tsx para no perder el evento
 * `beforeinstallprompt`, que Chrome lanza muy pronto.
 */
import { useSyncExternalStore } from 'react'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferred: BeforeInstallPromptEvent | null = null
let installed = false
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferred = e as BeforeInstallPromptEvent
    emit()
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    installed = true
    emit()
  })
}

export function isStandalone(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches || window.matchMedia('(display-mode: minimal-ui)').matches
}

/**
 * ¿Es Chrome de verdad? Se mira la marca del navegador (User-Agent Client Hints) y,
 * si no está, el User-Agent. En Xiaomi lo habitual es abrir enlaces en "Mi Browser",
 * que no instala PWAs como Chrome. Aquí sí hace falta saber el navegador: no es
 * detección de táctil.
 */
export function isChrome(): boolean {
  const brands = (navigator as Navigator & { userAgentData?: { brands: { brand: string }[] } }).userAgentData?.brands
  if (brands?.length) return brands.some((b) => b.brand === 'Google Chrome')
  const ua = navigator.userAgent
  return /Chrome\/\d/.test(ua) && !/EdgA|Edg\/|OPR|SamsungBrowser|MiuiBrowser|XiaoMi|HeyTapBrowser|YaBrowser|UCBrowser|Firefox|FxiOS|wv\)/.test(ua)
}

/** Enlace que en Android abre esta misma página directamente en Chrome. */
export function chromeIntentUrl(href = location.href): string {
  const u = new URL(href)
  return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=${u.protocol.replace(':', '')};package=com.android.chrome;end`
}

export type InstallState = 'installed' | 'can-install' | 'not-chrome' | 'unavailable'

function snapshot(): InstallState {
  if (installed || isStandalone()) return 'installed'
  if (deferred) return 'can-install'
  if (!isChrome()) return 'not-chrome'
  return 'unavailable'
}

export function useInstallState(): InstallState {
  return useSyncExternalStore((l) => {
    listeners.add(l)
    return () => listeners.delete(l)
  }, snapshot)
}

export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false
  await deferred.prompt()
  const { outcome } = await deferred.userChoice
  deferred = null
  emit()
  return outcome === 'accepted'
}
