/** Arranque de la sincronización en la app. Nada de esto bloquea ni avisa a la familia: es invisible. */
import { getSetting, onLocalChange } from '../db/repo'
import { firebaseConfig } from './firebaseConfig'
import { flushOutbox, loadCachedRemote, refreshRemote } from './sync'
import type { SyncTransport } from './types'

let transportPromise: Promise<SyncTransport | null> | null = null

function transport(): Promise<SyncTransport | null> {
  if (!firebaseConfig) return Promise.resolve(null)
  transportPromise ??= import('./firestoreTransport')
    .then((m) => m.createFirestoreTransport(firebaseConfig!))
    .catch((e) => {
      console.warn('[sync] No se pudo cargar Firebase', e)
      transportPromise = null
      return null
    })
  return transportPromise
}

export const syncEnabled = () => firebaseConfig !== null

/**
 * Antes de enseñar el entreno: rutina guardada y, si hay red rápida, la más reciente.
 * El tiempo límite cubre TODO (descargar Firebase + la rutina): con mala cobertura nunca se queda la pantalla en blanco.
 */
export async function prepareContent(profileId: string, timeoutMs = 2500): Promise<void> {
  await loadCachedRemote()
  if (!navigator.onLine || !syncEnabled()) return
  const update = transport().then((t) => (t ? refreshRemote(t, profileId, timeoutMs) : null))
  update.catch(() => {})
  await Promise.race([update, new Promise((r) => setTimeout(r, timeoutMs))])
}

let flushing = false
let timer: ReturnType<typeof setTimeout> | undefined

async function flush() {
  if (flushing || !navigator.onLine) return
  const token = await getSetting<string>('syncToken')
  const tokenProfile = await getSetting<string>('syncProfile')
  if (!token || !tokenProfile) return
  const t = await transport()
  if (!t) return
  flushing = true
  try {
    await flushOutbox(t, token, tokenProfile, __APP_VERSION__)
  } finally {
    flushing = false
  }
}

const scheduleFlush = (ms = 1500) => {
  clearTimeout(timer)
  timer = setTimeout(() => void flush(), ms)
}

let started = false
/** Envía lo pendiente al abrir, al recuperar la red, al volver a la app y tras cada serie marcada. */
export function startSync() {
  if (started || !syncEnabled()) return
  started = true
  onLocalChange(() => scheduleFlush())
  window.addEventListener('online', () => scheduleFlush(0))
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flush()
    else scheduleFlush(0)
  })
  scheduleFlush(2000)
}
