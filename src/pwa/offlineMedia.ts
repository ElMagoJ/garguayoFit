import { allVideoUrls } from '../content'

/**
 * Descarga los vídeos a la caché que usa el service worker (con soporte de Range),
 * para que se vean sin conexión. Las fotos y GIF ya van en el precache.
 */
export async function cacheVideos() {
  if (!('caches' in window) || !navigator.onLine) return
  const urls = allVideoUrls()
  if (!urls.length) return
  const cache = await caches.open('garguayofit-videos')
  for (const url of urls) {
    const abs = new URL(url, location.href).href
    if (!(await cache.match(abs))) await cache.add(abs).catch(() => {})
  }
}
