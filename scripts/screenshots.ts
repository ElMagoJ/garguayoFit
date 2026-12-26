/**
 * Capturas de cada pantalla en viewports de móvil Android, con el Chrome instalado.
 * Uso: npm run shots   → docs/screenshots/<ancho>/*.png
 */
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium, devices, type Page } from 'playwright'
import { paceClicks } from './lib/paced'
import { build, preview } from 'vite'

// Se usa el build de producción (con service worker) para probar lo mismo que se publica.
/** `sizes` (capturas de los dos tamaños) o `update` (actualización y sin conexión): se pueden lanzar a la vez. Sin nada, todo. */
const only = process.argv[2]
const outDir = `node_modules/.cache/dist-shots-${only ?? 'all'}`
const port = only === 'update' ? 5195 : 5199
const buildAs = (version: string) => {
  process.env.APP_VERSION = version
  return build({ logLevel: 'error', build: { outDir, emptyOutDir: true } })
}
await buildAs('0.1.0-capturas')
const server = await preview({ build: { outDir }, preview: { port, strictPort: true }, logLevel: 'error' })
const url = `http://localhost:${port}/`

const viewports = [
  { name: '360', width: 360, height: 800 }, // Xiaomi pequeño
  { name: '412', width: 412, height: 915 }, // Redmi Note
]

/** Al abrir, la app enseña el inicio si el entreno de hoy no tiene nada marcado: se pulsa Empezar. */
async function enter(p: Page) {
  const empezar = p.getByRole('button', { name: 'Empezar' })
  const ejercicio = p.getByText('Ejercicio 1 de')
  await empezar.or(ejercicio).first().waitFor()
  if (await empezar.isVisible()) await empezar.click()
  await ejercicio.waitFor()
}

const browser = await chromium.launch({ channel: 'chrome' })
try {
  // Los dos tamaños a la vez: cada uno en su ventana.
  await Promise.all((only === 'update' ? [] : viewports).map(async (vp) => {
    const dir = resolve('docs/screenshots', vp.name)
    mkdirSync(dir, { recursive: true })
    const ctx = await browser.newContext({
      ...devices['Pixel 7'],
      viewport: { width: vp.width, height: vp.height },
      deviceScaleFactor: 2,
      locale: 'es-ES',
    })
    const page = await ctx.newPage()
    paceClicks(page)
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    const shot = async (name: string, full = false) => {
      await page.waitForTimeout(450)
      // Nada debe desbordar en horizontal: en móvil Chrome ensancharía la página entera.
      // Se compara con el ancho real del móvil, no con innerWidth (que crece junto con la página).
      const overflow = await page.evaluate(`document.documentElement.scrollWidth - ${vp.width}`)
      if ((overflow as number) > 0) errors.push(`${name}: desborda ${overflow}px en horizontal`)
      await page.screenshot({ path: resolve(dir, `${name}.png`), fullPage: full })
      console.log(`  ${vp.name}/${name}.png`)
    }

    await page.goto(url)
    await page.getByText('¿Quién va a entrenar?').waitFor()
    await shot('01-elegir-persona')

    await page.getByRole('button', { name: /Yoli/ }).click()
    await page.getByRole('button', { name: 'Empezar' }).waitFor()
    await shot('01b-inicio')
    await enter(page)
    await shot('02-hoy-ejercicio-1')
    await shot('02b-hoy-ejercicio-1-completo', true)

    await subirPeso(page, 8)
    await page.getByRole('button', { name: 'Hecha' }).click()
    await shot('03-serie-marcada', true)

    // «Ver cómo se hace» solo sale si el ejercicio tiene foto de la máquina (si no, la animación ya está en la tarjeta).
    if (await page.getByRole('button', { name: 'Ver cómo se hace' }).count()) {
      await page.getByRole('button', { name: 'Ver cómo se hace' }).click()
      await shot('04-video')
      await page.getByRole('button', { name: 'Cerrar' }).click()
    }

    // Cambiar el entreno solo para hoy: la lista para elegir otro ejercicio.
    await page.getByRole('button', { name: 'Añadir otro ejercicio' }).click()
    await page.locator('.pick').first().waitFor()
    await shot('04b-elegir-ejercicio')
    await page.getByRole('button', { name: 'Volver' }).click()

    await page.getByRole('button', { name: /Ver lo que hice/ }).click()
    if (await page.getByRole('dialog').count()) {
      await shot('05-historial')
      await page.goBack()
    }

    await page.getByRole('button', { name: 'Ajustes' }).click()
    await shot('06-ajustes')
    await page.evaluate(`document.querySelector('.overlay').scrollTo(0, 1e5)`)
    await shot('06b-ajustes-abajo')
    await page.getByRole('button', { name: 'Volver' }).click()

    // Completar todo y terminar.
    let zeroShot = false
    for (;;) {
      while (await page.getByRole('button', { name: 'Hecha' }).count()) {
        // Primera vez con peso 0: comprobar el aviso una vez y poner peso.
        const peso = page.getByRole('group', { name: 'Peso' }).locator('.stepper__num')
        if ((await peso.count()) && (await peso.textContent()) === '0') {
          if (!zeroShot) {
            await page.getByRole('button', { name: 'Hecha' }).click()
            await page.getByText('El peso está en 0 kg').waitFor()
            await shot('15-aviso-peso-cero')
            await page.getByRole('button', { name: 'Poner el peso' }).click()
            zeroShot = true
          }
          await subirPeso(page, 4)
        }
        // Llegar a 10 repes para provocar la subida de peso la próxima vez.
        const repes = page.getByRole('group', { name: 'Repes' }).locator('.stepper__num')
        for (let n = Number(await repes.textContent()); n < 10; n++) await page.getByRole('button', { name: 'Subir repes' }).click()
        await page.getByRole('button', { name: 'Hecha' }).click()
        await page.waitForTimeout(120)
      }
      const next = page.getByRole('button', { name: 'Siguiente' })
      if (await next.count()) await next.click()
      else break
    }
    await shot('07-ultimo-ejercicio')
    // Si Android cierra la app entre series, al volver sigue en el ejercicio pendiente.
    await page.reload()
    // Sigue en el último ejercicio (Ejercicio N de N), no vuelve al primero.
    await page.getByText(/Ejercicio (\d+) de \1$/).waitFor()
    console.log('  ✓ al recargar sigue en el último ejercicio')
    await page.getByRole('button', { name: 'Terminar' }).click()
    await shot('08-hecho')

    // Día siguiente: simular que la última sesión fue ayer para ver la subida de peso.
    await page.evaluate(async () => {
      const req = indexedDB.open('garguayofit')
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
    await enter(page)
    await shot('09-otro-dia')
    await page.getByRole('button', { name: 'Siguiente' }).click()
    // Sin foto de la máquina, la tarjeta ya enseña la animación y no hay botón "Ver cómo se hace".
    const verComo = page.getByRole('button', { name: 'Ver cómo se hace' })
    if (await verComo.isVisible()) {
      await verComo.click()
      await shot('09b-gif')
      await page.getByRole('button', { name: 'Cerrar' }).click()
    } else await shot('09b-gif')

    // Volver al día A desde Ajustes: ahí toca subir peso.
    await page.getByRole('button', { name: 'Ajustes' }).click()
    await page.getByRole('button', { name: 'Empuje' }).click()
    // La primera serie del ejercicio 1 se marcó con 10 veces; el ejercicio 2 llegó al tope.
    await page.getByRole('button', { name: 'Siguiente' }).click()
    await page.getByText('Hoy sube a').waitFor()
    await page.getByText('Hoy sube a').scrollIntoViewIfNeeded()
    await shot('10-sube-peso')

    // Mantener pulsado − hasta el mínimo no debe dejar la repetición enganchada.
    const bajar = page.getByRole('button', { name: 'Bajar repes' })
    await bajar.scrollIntoViewIfNeeded()
    const box = (await bajar.boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await page.waitForTimeout(2500)
    await page.mouse.up()
    const veces = page.getByRole('group', { name: 'Repes' }).locator('.stepper__num')
    if ((await veces.textContent()) !== '1') throw new Error('Mantener pulsado no llegó a 1')
    await page.getByRole('button', { name: 'Subir repes' }).click()
    await page.waitForTimeout(400)
    if ((await veces.textContent()) !== '2') throw new Error(`Repetición enganchada: veces = ${await veces.textContent()}`)
    console.log('  ✓ mantener pulsado se para en el límite')

    // Caso extremo de ancho: un peso de tres cifras con decimal.
    for (let k = 0; k < 36; k++) await page.getByRole('button', { name: 'Subir peso' }).click()
    await shot('10b-peso-grande')

    // Instalación: simular que Chrome ofrece instalar (el evento real no salta en modo automatizado).
    await page.getByRole('button', { name: 'Ajustes' }).click()
    // Como texto: tsx añade ayudantes (__name) a las funciones que no existen en la página.
    await page.evaluate(`(() => {
      const e = new Event('beforeinstallprompt')
      e.prompt = () => Promise.resolve()
      e.userChoice = Promise.resolve({ outcome: 'dismissed' })
      window.dispatchEvent(e)
    })()`)
    await page.getByRole('dialog').getByRole('button', { name: 'Instalar app' }).waitFor()
    await page.getByRole('dialog').getByRole('button', { name: 'Instalar app' }).scrollIntoViewIfNeeded()
    await shot('11-ajustes-instalar')
    await page.evaluate(`document.querySelector('.overlay').scrollTo(0, 1e5)`)
    await shot('11b-ajustes-copia')

    // Modo claro (el oscuro es el de por defecto).
    await page.getByRole('button', { name: 'Claro' }).click()
    await page.evaluate(`document.querySelector('.overlay').scrollTo(0, 0)`)
    await shot('16-claro-ajustes')
    await page.getByRole('button', { name: 'Volver' }).click()
    await page.evaluate(`window.scrollTo(0, 0)`)
    await shot('16b-claro-hoy')
    await page.getByRole('button', { name: 'Ajustes' }).click()
    await page.getByRole('button', { name: 'Oscuro' }).click()
    await page.getByRole('button', { name: 'Volver' }).click()

    if (errors.length) console.error('Errores en consola:\n' + errors.join('\n'))
    await ctx.close()

    // Navegador que no es Chrome (p. ej. el de Xiaomi).
    const other = await browser.newContext({
      ...devices['Pixel 7'],
      viewport: { width: vp.width, height: vp.height },
      deviceScaleFactor: 2,
      userAgent:
        'Mozilla/5.0 (Linux; U; Android 14; es-es; 23090RA98G Build/UP1A) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/112.0.5615.136 Mobile Safari/537.36 XiaoMi/MiuiBrowser/18.4.30',
    })
    await other.addInitScript(`Object.defineProperty(navigator, 'userAgentData', { get: () => undefined })`)
    const p2 = await other.newPage()
    await p2.goto(url)
    await p2.getByText('Ábrela en Chrome').waitFor()
    await p2.waitForTimeout(400)
    await p2.screenshot({ path: resolve(dir, '12-no-es-chrome.png') })
    console.log(`  ${vp.name}/12-no-es-chrome.png`)
    await other.close()

    // Enlace personal: entra directo en el entrenamiento de Celia, sin elegir persona.
    const linkCtx = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 2 })
    const p3 = await linkCtx.newPage()
    await p3.goto(url + '#celia')
    await enter(p3)
    if (p3.url().includes('#')) throw new Error('El enlace personal no limpia la URL')
    await p3.getByRole('button', { name: 'Ajustes' }).click()
    await p3.getByText('Ahora entrena: Celia').waitFor()
    console.log('  ✓ enlace personal #celia entra directo')
    await linkCtx.close()
  }))

  if (only !== 'sizes') await update()
} finally {
  await browser.close()
  await new Promise<void>((r) => server.httpServer.close(() => r()))
}

async function update() {
  // Actualización: abrir la app, publicar otra versión y comprobar el aviso.
  const dir = resolve('docs/screenshots', '412')
  const ctx = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, deviceScaleFactor: 2 })
  const page = await ctx.newPage()
  await page.goto(url)
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await page.getByText('¿Quién va a entrenar?').waitFor()
  await page.getByRole('button', { name: /Yoli/ }).click()
  await enter(page)
  await subirPeso(page, 4)
  await page.getByRole('button', { name: 'Hecha' }).click()
  await buildAs('0.1.1-capturas')
  // Escribiendo un peso cuando llega la versión nueva: se espera, y el número se guarda.
  await page.locator('.set--open .stepper__value').first().click()
  await page.keyboard.type('57')
  await page.evaluate(async () => {
    const r = (await navigator.serviceWorker.getRegistration())!
    await r.update()
    while (!r.waiting) await new Promise((f) => setTimeout(f, 100))
  })
  await page.waitForTimeout(800)
  if (await page.getByText('Hay una versión nueva').isVisible()) throw new Error('La actualización tapa el número que se escribe')
  await page.keyboard.press('Enter')
  await page.getByText('Hay una versión nueva').waitFor({ timeout: 20_000 })
  await page.waitForTimeout(400)
  await page.screenshot({ path: resolve(dir, '13-version-nueva.png') })
  console.log('  412/13-version-nueva.png')
  // Es obligatoria: solo hay un botón y recargar no la quita. El entreno a medias sigue ahí después.
  await page.reload()
  await page.getByText('Hay una versión nueva').waitFor({ timeout: 20_000 })
  if ((await page.getByRole('button').count()) !== 1) throw new Error('La actualización se puede saltar')
  await page.getByRole('button', { name: 'Actualizar' }).click()
  await page.getByText('Ejercicio 1 de').waitFor({ timeout: 20_000 })
  await page.locator('.set--done').first().waitFor()
  await page.locator('.set--open .stepper__num', { hasText: '57' }).waitFor()
  console.log('  ✓ actualización obligatoria, sin perder la serie marcada ni el número a medio escribir')
  await page.getByRole('button', { name: 'Ajustes' }).click()
  const version = await page.getByText(/^Versión /).textContent()
  console.log(`  Tras actualizar: ${version}`)
  if (!version?.includes('0.1.1')) throw new Error('La actualización no se aplicó')

  // Sin conexión: la app instalada sigue funcionando.
  await ctx.setOffline(true)
  await page.reload()
  await enter(page)
  const gifOk = await page.evaluate(`(() => {
    const imgs = [...document.images]
    return imgs.length > 0 && imgs.every((i) => i.complete && i.naturalWidth > 0)
  })()`)
  console.log(`  Sin conexión: app y foto cargan = ${gifOk}`)
  await page.screenshot({ path: resolve(dir, '14-sin-conexion.png') })
  await ctx.close()
}

async function subirPeso(page: Page, n: number) {
  const plus = page.getByRole('button', { name: 'Subir peso' })
  if (!(await plus.count())) return
  for (let k = 0; k < n; k++) await plus.click()
}
