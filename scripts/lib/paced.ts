import type { Locator, Page } from 'playwright'

/**
 * Toques a ritmo de persona: la app ignora un segundo toque inmediato en el mismo sitio (src/taps.ts),
 * y Playwright pulsa más rápido que cualquier dedo. Cada página lleva su propio ritmo.
 */
export function paceClicks(page: Page, gap = 460) {
  const proto = Object.getPrototypeOf(page.locator('body')) as Locator & { paced?: boolean }
  if (proto.paced) return
  proto.paced = true
  const click = proto.click
  const last = new WeakMap<Page, number>()
  proto.click = async function (this: Locator, ...args) {
    const wait = (last.get(this.page()) ?? 0) + gap - Date.now()
    if (wait > 0) await new Promise((r) => setTimeout(r, wait))
    try {
      return await click.apply(this, args)
    } finally {
      last.set(this.page(), Date.now())
    }
  }
}
