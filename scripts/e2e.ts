/**
 * Prueba de punta a punta en Chrome con el build de producción: varias semanas de uso real con un
 * reloj falso, tocando la app como lo haría alguien de la familia.
 * Uso: npm run e2e
 *
 * Firebase está bloqueado: la prueba nunca escribe en los datos de verdad.
 */
import { chromium, devices, type Page } from 'playwright'
import { paceClicks } from './lib/paced'
import { build, preview } from 'vite'
import { readFileSync } from 'node:fs'

// Lo que sube el primer ejercicio de Empuje de Jaco, sacado del contenido real (no fijo en la prueba).
const content = (f: string) => JSON.parse(readFileSync(new URL(`../content/${f}`, import.meta.url), 'utf8'))
const ROUTINES = content('routines.json')
const FIRST = ROUTINES.routines.find((r: { id: string }) => r.id === ROUTINES.profiles.find((p: { id: string }) => p.id === 'jaco').routine).days[0].exercises[0]
const TIRON = ROUTINES.routines.find((r: { id: string }) => r.id === ROUTINES.profiles.find((p: { id: string }) => p.id === 'jaco').routine).days[1].exercises[0]
const INC: number = content('exercises.json').exercises.find((e: { id: string }) => e.id === FIRST.exercise).weightIncrement
const UP = 40 + INC
const UP_TXT = String(UP).replace('.', ',')

process.env.APP_VERSION = '0.0.0-e2e'
// Carpeta propia: así se puede lanzar a la vez que las capturas, que usan dist/.
const outDir = 'node_modules/.cache/dist-e2e'
await build({ logLevel: 'error', build: { outDir, emptyOutDir: true } })
const server = await preview({ build: { outDir }, preview: { port: 5198, strictPort: true }, logLevel: 'error' })
const url = 'http://localhost:5198/'

const failures: string[] = []
function check(cond: boolean, what: string) {
  console.log(`  ${cond ? 'ok ' : 'MAL'} ${what}`)
  if (!cond) failures.push(what)
}

const browser = await chromium.launch({ channel: 'chrome' })
const ctx = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, locale: 'es-ES', serviceWorkers: 'block' })
await ctx.route(/googleapis\.com|firebaseio\.com|firestore/, (r) => r.abort())
const page = await ctx.newPage()
paceClicks(page)
const errors: string[] = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => m.type() === 'error' && !/net::ERR_FAILED|Failed to load resource|firestore|Firebase/i.test(m.text()) && errors.push(m.text()))

// Lunes 5 de enero de 2026, 18:00.
const T0 = new Date(2026, 0, 5, 18, 0).getTime()
const DAY = 86_400_000

/** Abre la app el día d (desde T0) a la hora h. */
async function openOn(p: Page, d: number, h = 0) {
  await p.clock.setFixedTime(T0 + d * DAY + h * 3600_000)
  await p.goto(url)
  await p.getByRole('button', { name: 'Empezar' }).or(p.getByText(/Ejercicio \d+ de/)).or(p.getByText('¿Quién va a entrenar?')).or(p.getByText(/Hecho por hoy/)).first().waitFor()
}
async function start(p: Page) {
  const b = p.getByRole('button', { name: 'Empezar' })
  await b.or(p.getByText(/Ejercicio \d+ de/)).first().waitFor()
  if (await b.isVisible()) await b.click()
  await p.getByText(/Ejercicio \d+ de/).waitFor()
}
const dayTitle = async (p: Page) => (await p.locator('.topbar__name').first().innerText()).trim()
const open = (p: Page) => p.locator('.set--open')
async function current(p: Page) {
  const w = await open(p).getByRole('group', { name: 'Peso' }).locator('.stepper__num').innerText()
  const r = await open(p).getByRole('group', { name: 'Repes' }).locator('.stepper__num').innerText()
  return `${w}x${r}`
}
async function typeWeight(p: Page, kg: string) {
  await open(p).getByRole('group', { name: 'Peso' }).locator('.stepper__value').click()
  const input = open(p).getByRole('textbox', { name: 'Peso en kg' })
  await input.fill(kg)
  await input.press('Enter')
}
async function setReps(p: Page, n: number) {
  await open(p).getByRole('group', { name: 'Repes' }).locator('.stepper__value').click()
  const input = open(p).getByRole('textbox', { name: 'Repes' })
  await input.fill(String(n))
  await input.press('Enter')
}
/** Marca la serie abierta con estas repes (y este peso, si se da). */
async function doSet(p: Page, reps: number, kg?: string) {
  if (kg) await typeWeight(p, kg)
  await setReps(p, reps)
  await open(p).getByRole('button', { name: 'Hecha' }).click()
  const zero = p.getByRole('button', { name: 'Marcar con 0 kg' })
  if (await zero.isVisible().catch(() => false)) await zero.click()
  await p.waitForTimeout(150)
}
async function terminar(p: Page, expectSheet?: RegExp) {
  // «Terminar» está en el último ejercicio: se llega tocando la barra de progreso.
  await p.getByRole('button', { name: /^Ir al ejercicio/ }).last().click()
  await p.getByRole('button', { name: 'Terminar' }).click()
  if (expectSheet) {
    await p.getByText(expectSheet).waitFor()
    return
  }
  const anyway = p.getByRole('button', { name: 'Terminar igualmente' })
  if (await anyway.isVisible().catch(() => false)) await anyway.click()
  await p.getByRole('button', { name: /Me faltó algo/ }).waitFor()
}

/** Casos sueltos que encontraron las pruebas a mano. Van en otras ventanas, a la vez que el recorrido. */
async function oddCases() {
  const ctx2 = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: 360, height: 800 }, locale: 'es-ES', serviceWorkers: 'block' })
  await ctx2.route((u) => u.hostname !== 'localhost', (r) => r.abort())
  const q = await ctx2.newPage()
  q.setDefaultTimeout(8000)
  q.on('pageerror', (e) => errors.push(e.message))
  await q.clock.setFixedTime(T0)
  await q.goto(url + '#yoli.codigo-inventado-123')
  await start(q)
  const markAll = async (weights: string[]) => {
    for (const w of weights) {
      await typeWeight(q, w)
      await q.waitForTimeout(500)
      await open(q).getByRole('button', { name: 'Hecha' }).click()
      await q.waitForTimeout(500)
    }
  }
  await markAll(['40', '45', '50'])
  // Doble toque en «Terminar»/«Cambiar de persona»: el segundo no pulsa lo que sale debajo.
  await q.getByRole('button', { name: 'Ajustes' }).click()
  await q.waitForTimeout(500)
  const dayBtn = q.locator('.settings__days .btn--primary')
  await dayBtn.click()
  await q.waitForTimeout(500)
  check((await q.locator('.set--done').count()) === 3, 'tocar el día en el que ya estás no borra nada de la pantalla')
  await q.getByRole('button', { name: 'Ajustes' }).click()
  await q.waitForTimeout(500)
  await q.locator('.settings__days .btn--quiet').first().click()
  check(await q.getByText(/Dejar este entreno/).isVisible(), 'cambiar de día con series hechas pregunta antes')
  await q.waitForTimeout(500)
  await q.getByRole('button', { name: 'No, seguir con el que estaba' }).click()
  await q.waitForTimeout(500)
  const change = q.getByRole('button', { name: 'Cambiar de persona' })
  await change.scrollIntoViewIfNeeded()
  const box = (await change.boundingBox())!
  await q.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
  await q.waitForTimeout(150)
  await q.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
  await q.waitForTimeout(300)
  check(await q.getByText('¿Quién va a entrenar?').isVisible(), 'un doble toque en «Cambiar de persona» no cambia de persona')
  await q.waitForTimeout(400)
  await q.getByRole('button', { name: 'Volver' }).click()
  // Semana siguiente: pesos distintos en cada serie. Marcar la 1.ª sin cambiarla respeta las demás.
  await q.clock.setFixedTime(T0 + 7 * DAY)
  await q.goto('about:blank')
  await q.goto(url)
  await q.getByRole('button', { name: 'Empezar' }).waitFor()
  await q.getByRole('button', { name: 'Ajustes' }).click()
  await q.waitForTimeout(500)
  await q.locator('.settings__days .btn').first().click()
  await q.waitForTimeout(500)
  await start(q)
  const w0 = await current(q)
  await open(q).getByRole('button', { name: 'Hecha' }).click()
  await q.waitForTimeout(500)
  const w1 = await current(q)
  check(w0.startsWith('40x') && w1.startsWith('45x'), `cada serie conserva su propuesta al marcar la anterior (${w0} → ${w1})`)
  // Doble toque en los bordes de «Hecha»: el segundo no cambia el número de la serie siguiente.
  const values = () =>
    q.evaluate(async () => {
      const name = (await indexedDB.databases()).find((x) => /garguayofit/i.test(x.name ?? ''))!.name!
      const d = await new Promise<IDBDatabase>((ok) => {
        const o = indexedDB.open(name)
        o.onsuccess = () => ok(o.result)
      })
      const all = await new Promise<{ id: number; weight: number; reps: number }[]>((ok) => {
        const g = d.transaction('sets').objectStore('sets').getAll()
        g.onsuccess = () => ok(g.result)
      })
      d.close()
      return all.map((x) => `${x.id}:${x.weight}x${x.reps}`).join()
    })
  for (const side of [0.08, 0.92]) {
    const before = await q.locator('.set--done').count()
    const btn = open(q).getByRole('button', { name: 'Hecha' })
    await btn.scrollIntoViewIfNeeded()
    const r = (await btn.boundingBox())!
    const v0 = await values()
    await q.touchscreen.tap(r.x + r.width * side, r.y + r.height / 2)
    await q.waitForTimeout(150)
    await q.touchscreen.tap(r.x + r.width * side, r.y + r.height / 2)
    await q.waitForTimeout(600)
    check((await values()) === v0 && (await q.locator('.set--done').count()) === before + 1, `doble toque en «Hecha» (borde ${side < 0.5 ? 'izquierdo' : 'derecho'}) marca una serie y no cambia ningún número`)
  }
  // «Quiero entrenar otra vez hoy» sin querer: descartarlo vuelve a «Hecho».
  await terminar(q)
  await q.getByText(/Hecho por hoy/).waitFor()
  await q.getByRole('button', { name: /otra vez hoy/ }).click()
  await q.getByRole('button', { name: 'Descartar el entreno de hoy' }).click()
  await q.getByRole('button', { name: 'Descartar entreno' }).click()
  check(await q.getByText(/Hecho por hoy/).waitFor({ timeout: 4000 }).then(() => true, () => false), 'descartar un «otra vez hoy» sin querer vuelve a «Hecho»')
  // Enlace personal con la app ya abierta en esa ventana.
  await q.evaluate(() => void (location.hash = '#celia.otro-codigo-inventado'))
  check(await q.getByText(/, Celia/).first().waitFor({ timeout: 6000 }).then(() => true, () => false), 'abrir un enlace con la app ya abierta cambia a esa persona')
  // El móvil no puede guardar: se dice.
  await start(q)
  await q.evaluate(() => {
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('sin espacio', 'QuotaExceededError')
    }
  })
  const seen = errors.length
  await open(q).getByRole('button', { name: 'Subir repes' }).click()
  check(await q.getByText('No se ha podido guardar').waitFor({ timeout: 4000 }).then(() => true, () => false), 'si no se puede guardar, sale un aviso')
  errors.splice(seen) // ese fallo es el que se ha provocado
  // Doble toque en «Instalar app»: se pide una vez y no sale ningún aviso falso.
  const inst = await ctx2.newPage()
  await inst.goto(url)
  await inst.getByRole('button', { name: 'Empezar' }).waitFor()
  // En texto: el compilador de las pruebas añade a las funciones algo que el navegador no conoce.
  await inst.evaluate(`{
    let n = 0
    const e = new Event('beforeinstallprompt')
    e.prompt = async () => {
      if (n++) throw new DOMException('ya pedido', 'InvalidStateError')
      await new Promise((r) => setTimeout(r, 300))
    }
    e.userChoice = new Promise((r) => setTimeout(() => r({ outcome: 'dismissed' }), 500))
    window.dispatchEvent(e)
  }`)
  await inst.getByRole('button', { name: 'Instalar app' }).dblclick()
  await inst.waitForTimeout(800)
  check((await inst.getByText('No se ha podido guardar').count()) === 0, 'doble toque en «Instalar app» no da un aviso falso')
  // Otro navegador (el de Xiaomi): «Copiar» y «Abrir en Chrome» llevan la persona y su código.
  const ctx3 = await browser.newContext({ ...devices['Pixel 7'], locale: 'es-ES', serviceWorkers: 'block', permissions: ['clipboard-read', 'clipboard-write'] })
  await ctx3.route((u) => u.hostname !== 'localhost', (r) => r.abort())
  await ctx3.addInitScript(() => {
    Object.defineProperty(navigator, 'userAgentData', { value: undefined })
    Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (Linux; Android 14) Chrome/120 Mobile XiaoMi/MiuiBrowser/14' })
  })
  const x = await ctx3.newPage()
  await x.goto(url + '#yoli.codigo-inventado-123')
  const go = x.getByRole('link', { name: 'Abrir en Chrome' })
  await go.waitFor()
  await x.waitForTimeout(300)
  check(((await go.getAttribute('href')) ?? '').includes('#yoli.codigo-inventado-123#Intent;'), '«Abrir en Chrome» conserva el enlace personal')
  await x.getByRole('button', { name: 'Copiar el enlace' }).click()
  await x.waitForTimeout(200)
  check((await x.evaluate(() => navigator.clipboard.readText())).endsWith('#yoli.codigo-inventado-123'), '«Copiar el enlace» también')
}
const odd = oddCases().catch((e) => void failures.push(`Casos sueltos: ${(e as Error).message.split('\n').slice(0, 3).join(' ')}`))

try {
  console.log('Día 0 (lunes): elige persona y hace Empuje a medias')
  await openOn(page, 0)
  await page.getByRole('button', { name: /Jaco/ }).click()
  await start(page)
  check((await dayTitle(page)).includes('Empuje'), 'empieza por Empuje')
  // Ejercicio 1: 40 kg, 2.ª serie con 10 → la próxima vez debe subir.
  await doSet(page, 11, '40')
  check((await current(page)) === `40x${FIRST.reps[0]}`, 'la 2.ª serie copia el peso escrito en la 1.ª (40 kg)')
  await doSet(page, 10)
  await doSet(page, 8)
  check(await page.getByRole('button', { name: 'Hacer otra serie' }).isVisible(), 'al acabar las series sale «Hacer otra serie»')
  await page.getByRole('button', { name: 'Siguiente' }).click()
  // Ejercicio 2: solo 2 series, la 2.ª con 9 → la próxima vez, mismo peso y una repe más.
  await doSet(page, 9, '20')
  await doSet(page, 9)
  await terminar(page)
  check(await page.getByText(/Primer entreno|Entreno cumplido|Día de récords|Vas a más|Toca subir/).first().isVisible(), 'pantalla final con su frase')

  console.log('Mismo día, un rato después: vuelve a abrir la app')
  await openOn(page, 0, 2)
  check(await page.getByRole('button', { name: /Me faltó algo/ }).isVisible(), 'sigue en la pantalla de «Hecho», no empieza otro entreno')

  console.log('Día 2: abre Tirón, no marca nada y sale')
  await openOn(page, 2)
  await start(page)
  check((await dayTitle(page)).includes('Tirón'), 'le toca Tirón')
  // Cambia el primer ejercicio por otro y añade uno más, solo para hoy.
  const exName = () => page.locator('.excard__name').first().innerText()
  const tironFirst = await exName()
  const total = async () => Number((await page.getByText(/Ejercicio \d+ de \d+/).first().innerText()).match(/de (\d+)/)![1])
  const n0 = await total()
  await page.getByRole('button', { name: 'Hacer otro en su lugar' }).click()
  const picked = (await page.locator('.pick__name').first().innerText()).trim()
  await page.locator('.pick').first().click()
  await page.locator('.excard__name', { hasText: picked }).waitFor({ timeout: 5000 }).catch(() => {})
  check((await exName()).trim() === picked && picked !== tironFirst.trim(), 'cambia un ejercicio por otro del catálogo')
  await page.getByRole('button', { name: 'Añadir otro ejercicio' }).click()
  await page.locator('.pick').first().click()
  await page.getByText(`de ${n0 + 1}`).first().waitFor({ timeout: 5000 }).catch(() => {})
  check((await total()) === n0 + 1 && (await page.getByRole('button', { name: 'Quitar este de hoy' }).isVisible()), 'añade un ejercicio más para hoy (y se puede quitar)')
  await page.getByRole('button', { name: 'Quitar este de hoy' }).click()
  await page.getByText(new RegExp(`Ejercicio \\d+ de ${n0}$`)).first().waitFor({ timeout: 5000 }).catch(() => {})
  check((await total()) === n0, 'quitarlo vuelve a dejar los de antes')
  await terminar(page, /No has marcado ninguna serie/)
  await page.getByRole('button', { name: 'Salir sin guardar' }).click()
  await page.getByRole('button', { name: 'Empezar' }).waitFor()

  console.log('Día 3: vuelve, sigue tocando Tirón; lo hace y se pasa de medianoche')
  await openOn(page, 3, 5) // 23:00
  await start(page)
  check((await dayTitle(page)).includes('Tirón'), 'salir sin marcar no gasta el día: sigue Tirón')
  check((await page.locator('.excard__name').first().innerText()).trim() === tironFirst.trim(), 'el cambio era solo para aquel entreno: vuelve el ejercicio de su rutina')
  await doSet(page, 10, '30')
  await openOn(page, 3, 6.5) // 00:30 del día siguiente
  check((await page.getByText(/Ejercicio \d+ de/).count()) > 0 && (await dayTitle(page)).includes('Tirón'), 'pasada la medianoche sigue en el mismo entreno')
  check((await page.locator('.set--done').count()) === 1, 'conserva la serie marcada antes de medianoche')
  await terminar(page)

  console.log('Día 5: Pierna, y la descarta con la papelera')
  await openOn(page, 5)
  await start(page)
  check((await dayTitle(page)).includes('Pierna'), 'le toca Pierna')
  await doSet(page, 10, '50')
  await page.getByRole('button', { name: 'Descartar el entreno de hoy' }).click()
  await page.getByRole('button', { name: 'Descartar entreno' }).click()
  await page.getByRole('button', { name: 'Empezar' }).waitFor()
  await openOn(page, 6)
  await start(page)
  check((await dayTitle(page)).includes('Pierna'), 'tras descartar, al día siguiente sigue tocando Pierna')
  await doSet(page, 10, '50')
  await terminar(page)

  console.log('Día 7: Empuje otra vez — ¿propone lo que toca?')
  await openOn(page, 7)
  await start(page)
  check((await dayTitle(page)).includes('Empuje'), 'vuelve a Empuje')
  check((await current(page)) === `${UP_TXT}x${FIRST.reps[0]}`, `ej. 1: la 2.ª serie llegó a 10 → sube ${INC} kg (${UP_TXT}) y vuelve a ${FIRST.reps[0]} repes`)
  check(await open(page).getByText(/40\s*kg\s*×\s*11/).first().isVisible(), 'junto a la serie se ve lo de la última vez (40 kg × 11)')
  await doSet(page, 8)
  await doSet(page, 8)
  await doSet(page, 7)
  await page.getByRole('button', { name: 'Siguiente' }).click()
  check((await current(page)) === '20x10', 'ej. 2: 2.ª serie con 9 → mismo peso y una repe más (20 × 10)')
  await page.locator('.set--pending').nth(1).click()
  check((await current(page)) === '20x10', 'ej. 2, serie 3 (no la hizo): copia la última que sí hizo')
  await page.locator('.set--pending').first().click()
  await doSet(page, 10)
  await doSet(page, 10)
  await doSet(page, 10)
  // Serie de más: se añade, se quita sin marcar y se vuelve a añadir y marcar.
  await page.getByRole('button', { name: 'Hacer otra serie' }).click()
  check((await current(page)) === '20x10', 'la serie de más copia la última')
  const before = await page.locator('.excard .set').count()
  await page.getByRole('button', { name: 'Quitar esta serie' }).click()
  await page.waitForTimeout(200)
  check((await page.locator('.excard .set').count()) === before - 1, 'quitar la serie de más la elimina')
  await page.getByRole('button', { name: 'Hacer otra serie' }).click()
  await doSet(page, 8)
  await terminar(page)
  check(await page.getByText(new RegExp(`De\\s*40\\s*a\\s*${UP_TXT}\\s*kg`)).first().isVisible(), `la pantalla final dice en qué ha mejorado (de 40 a ${UP_TXT} kg)`)
  check(await page.getByText(/2\s*repes más con 20\s*kg/).first().isVisible(), 'y compara serie a serie: «2 repes más con 20 kg» (no suma la serie de más)')

  console.log('Día 9: Tirón con 30 kg 10 la última vez (1 serie) → sin 2.ª serie no sube')
  await openOn(page, 9)
  await start(page)
  check((await current(page)) === `30x${Math.min(11, TIRON.reps[1])}`, 'con una sola serie hecha no sube: mismo peso, una repe más sin pasar del máximo')
  await terminar(page, /No has marcado ninguna serie/)
  await page.getByRole('button', { name: 'Salir sin guardar' }).click()

  console.log('Día 50: vuelve tras más de un mes')
  await openOn(page, 50)
  await start(page)
  check((await dayTitle(page)).includes('Tirón'), 'sigue por Tirón')
  check((await current(page)) === '30x10', 'tras un mes propone lo mismo que la última vez (30 × 10)')
  check(await page.getByText('Tras el descanso, lo mismo').first().isVisible(), 'y lo explica: «Tras el descanso, lo mismo»')

  console.log('Ajustes → Cambiar de persona → Volver: no se queda atascado')
  await page.getByRole('button', { name: 'Ajustes' }).click()
  await page.getByRole('button', { name: /Cambiar de persona/ }).click()
  await page.getByRole('button', { name: 'Volver' }).click()
  await page.waitForTimeout(300)
  if (await page.getByRole('button', { name: 'Volver' }).isVisible()) await page.getByRole('button', { name: 'Volver' }).click()
  await page.getByText(/Ejercicio \d+ de/).waitFor()
  check((await dayTitle(page)).includes('Tirón'), 'vuelve al entreno de Jaco sin perder nada')

  console.log('Cinta: la añade en el gimnasio, apunta duración, velocidad e inclinación, y la próxima vez sale igual')
  const addTreadmill = async () => {
    await page.getByRole('button', { name: 'Añadir otro ejercicio' }).click()
    await page.getByRole('radio', { name: 'Cardio' }).click()
    await page.locator('.pick', { hasText: 'Andar en cinta' }).click()
    await page.locator('.excard__name', { hasText: 'Andar en cinta' }).waitFor()
  }
  const field = (name: string) => open(page).getByRole('group', { name })
  const typeIn = async (name: string, v: string) => {
    await field(name).locator('.stepper__value').click()
    await field(name).getByRole('textbox').fill(v)
    await field(name).getByRole('textbox').press('Enter')
  }
  const cinta = async () => (await Promise.all(['Duración', 'Velocidad', 'Inclinación'].map((n) => field(n).locator('.stepper__num').innerText()))).join(' / ')
  await addTreadmill()
  check((await open(page).getByRole('group', { name: 'Peso' }).count()) + (await open(page).getByRole('group', { name: 'Repes' }).count()) === 0, 'la cinta no pide peso ni repes')
  await typeIn('Duración', '30')
  await typeIn('Velocidad', '5,4')
  await field('Velocidad').getByRole('button', { name: /^Subir/ }).click()
  await typeIn('Inclinación', '2')
  await field('Inclinación').getByRole('button', { name: /^Subir/ }).click()
  await page.waitForTimeout(150)
  check((await cinta()) === '30 / 5,5 / 2,5', 'escribe y retoca con +: 30 min, 5,5 km/h, 2,5 %')
  await typeIn('Velocidad', '99')
  check((await cinta()) === '30 / 5,5 / 2,5', 'una velocidad imposible (99) se ignora')
  check(await page.getByText(/Velocidad: entre 0,5 y 25/).isVisible(), 'y avisa de los límites')
  // Con el teclado abierto: + suma sobre lo escrito, y «Hecho» no guarda un número que no vale.
  await field('Duración').locator('.stepper__value').click()
  await field('Duración').getByRole('textbox').fill('29')
  await field('Duración').getByRole('button', { name: /^Subir/ }).click()
  await page.waitForTimeout(200)
  check((await cinta()) === '30 / 5,5 / 2,5', 'escribir 29 y tocar + da 30')
  await field('Velocidad').locator('.stepper__value').click()
  await field('Velocidad').getByRole('textbox').fill('55')
  await open(page).getByRole('button', { name: 'Hecho' }).click()
  check((await open(page).count()) === 1 && (await page.getByText(/Velocidad: entre 0,5 y 25/).isVisible()), 'escribir 55 y tocar «Hecho» avisa en vez de guardar otro número')
  await open(page).getByRole('button', { name: 'Hecho' }).click()
  await page.waitForTimeout(150)
  await page.getByRole('button', { name: 'Ver lo que hice otros días' }).click()
  check(await page.locator('.history__tramos li', { hasText: /30.*5,5.*2,5/ }).first().waitFor({ timeout: 5000 }).then(() => true, () => false), 'el historial enseña los tres datos')
  await page.getByRole('button', { name: 'Volver' }).click()
  await openOn(page, 50, 0.2)
  await start(page)
  await terminar(page)
  check(await page.getByText('Cardio hecho').isVisible(), 'un día solo de cinta cuenta como entreno')
  check((await page.locator('main').innerText()).includes('30') && (await page.getByText('Kilos movidos').count()) === 0, 'y la pantalla final habla de minutos, no de kilos')
  await openOn(page, 52)
  await start(page)
  await addTreadmill()
  check((await cinta()) === '30 / 5,5 / 2,5', 'la próxima vez propone lo mismo')

  await odd
} catch (e) {
  failures.push(`Error: ${(e as Error).message.split('\n')[0]}`)
  await page.screenshot({ path: '.tmp/e2e-fallo.png' }).catch(() => {})
  console.log('  (captura del fallo en .tmp/e2e-fallo.png)')
} finally {
  await browser.close()
  server.httpServer.close()
}

if (errors.length) failures.push(...errors.map((e) => `Consola: ${e}`))
console.log(failures.length ? `\n${failures.length} fallo(s):\n- ${failures.join('\n- ')}` : '\nTodo bien.')
process.exit(failures.length ? 1 : 0)
