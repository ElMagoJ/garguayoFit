/** Tema claro/oscuro. Oscuro por defecto; la elección se guarda en este móvil. */
import { useSyncExternalStore } from 'react'

export type Theme = 'dark' | 'light'
const KEY = 'garguayofit:theme'
const COLORS: Record<Theme, string> = { dark: '#0D1525', light: '#EEF1F5' }
const listeners = new Set<() => void>()

export function getTheme(): Theme {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'
}

export function setTheme(theme: Theme) {
  if (theme === 'light') document.documentElement.dataset.theme = 'light'
  else delete document.documentElement.dataset.theme
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', COLORS[theme])
  try {
    localStorage.setItem(KEY, theme)
  } catch {
    /* modo privado: no pasa nada, solo no se recuerda */
  }
  listeners.forEach((l) => l())
}

export function useTheme(): Theme {
  return useSyncExternalStore((l) => {
    listeners.add(l)
    return () => listeners.delete(l)
  }, getTheme)
}
