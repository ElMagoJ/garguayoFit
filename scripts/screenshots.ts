/**
 * Capturas de cada pantalla en viewports de móvil Android, con el Chrome instalado.
 * Uso: npm run shots   → docs/screenshots/<ancho>/*.png
 */
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium, devices, type Page } from 'playwright'
import { createServer } from 'vite'

const server = await createServer({ server: { port: 5199, strictPort: true }, logLevel: 'error' })
await server.listen()
const url = 'http://localhost:5199/'

const viewports = [
  { name: '360', width: 360, height: 800 }, // Xiaomi pequeño
  { name: '412', width: 412, height: 915 }, // Redmi Note
]

const browser = await chromium.launch({ channel: 'chrome' })
try {
  for (const vp of viewports) {
    const dir = resolve('docs/screenshots', vp.name)
    mkdirSync(dir, { recursive: true })
    const ctx = await browser.newContext({
      ...devices['Pixel 7'],
      viewport: { width: vp.width, height: vp.height },
      deviceScaleFactor: 2,
      locale: 'es-ES',
    })
    const page = await ctx.newPage()
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    const shot = async (name: string, full = false) => {
      await page.waitForTimeout(450)
      await page.screenshot({ path: resolve(dir, `${name}.png`), fullPage: full })
      console.log(`  ${vp.name}/${name}.png`)
    }

    await page.goto(url)
    await page.getByText('¿Quién va a entrenar?').waitFor()
    await shot('01-elegir-persona')

    await page.getByRole('button', { name: /Mamá/ }).click()
    await page.getByText('Ejercicio 1 de').waitFor()
    await shot('02-hoy-ejercicio-1')
    await shot('02b-hoy-ejercicio-1-completo', true)

    await subirPeso(page, 8)
    await page.getByRole('button', { name: 'Hecha' }).click()
    await shot('03-serie-marcada', true)

    await page.getByRole('button', { name: 'Ver cómo se hace' }).click()
    await shot('04-video')
    await page.getByRole('button', { name: 'Cerrar' }).click()

    await page.getByRole('button', { name: /Ver lo que hice/ }).click()
    if (await page.getByRole('dialog').count()) {
      await shot('05-historial')
      await page.goBack()
    }

    await page.getByRole('button', { name: 'Ajustes' }).click()
    await shot('06-ajustes', true)
    await page.getByRole('button', { name: 'Volver' }).click()

    // Completar todo y terminar.
    for (;;) {
      while (await page.getByRole('button', { name: 'Hecha' }).count()) {
        // Llegar al tope del rango para provocar la subida de peso la próxima vez.
        await page.getByRole('button', { name: 'Subir veces' }).click()
        await page.getByRole('button', { name: 'Subir veces' }).click()
        await page.getByRole('button', { name: 'Hecha' }).click()
        await page.waitForTimeout(120)
      }
      const next = page.getByRole('button', { name: 'Siguiente' })
      if (await next.count()) await next.click()
      else break
    }
    await shot('07-ultimo-ejercicio')
    await page.getByRole('button', { name: 'Terminar' }).click()
    await shot('08-hecho')

    // Día siguiente: simular que la última sesión fue ayer para ver la subida de peso.
    await page.evaluate(async () => {
      const req = indexedDB.open('apunta')
      const db: IDBDatabase = await new Promise((r) => (req.onsuccess = () => r(req.result)))
      const tx = db.transaction('sessions', 'readwrite')
      const store = tx.objectStore('sessions')
      const all: { id: number; startedAt: number; finishedAt: number }[] = await new Promise(
        (r) => ((store.getAll() as IDBRequest).onsuccess = (e) => r((e.target as IDBRequest).result)),
      )
      for (const s of all) store.put({ ...s, startedAt: s.startedAt - 2 * 86_400_000, finishedAt: s.finishedAt - 2 * 86_400_000 })
      await new Promise((r) => (tx.oncomplete = r))
    })
    await page.reload()
    await page.getByText('Ejercicio 1 de').waitFor()
    await shot('09-otro-dia')
    await page.getByRole('button', { name: 'Ver cómo se hace' }).click()
    await shot('09b-gif')
    await page.getByRole('button', { name: 'Cerrar' }).click()

    // Volver al día A desde Ajustes: ahí toca subir peso.
    await page.getByRole('button', { name: 'Ajustes' }).click()
    await page.getByRole('button', { name: 'Día A' }).click()
    // La primera serie del ejercicio 1 se marcó con 10 veces; el ejercicio 2 llegó al tope.
    await page.getByRole('button', { name: 'Siguiente' }).click()
    await page.getByText('Hoy sube a').waitFor()
    await page.getByText('Hoy sube a').scrollIntoViewIfNeeded()
    await shot('10-sube-peso')

    if (errors.length) console.error('Errores en consola:\n' + errors.join('\n'))
    await ctx.close()
  }
} finally {
  await browser.close()
  await server.close()
}

async function subirPeso(page: Page, n: number) {
  const plus = page.getByRole('button', { name: 'Subir peso' })
  if (!(await plus.count())) return
  for (let k = 0; k < n; k++) await plus.click()
}
