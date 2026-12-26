/**
 * Al escribir un número, ¿se ve? Chrome de escritorio no abre teclado, así que se imita de dos formas:
 * tapando la parte de abajo sin que la página se entere, y encogiendo la pantalla.
 */
import { chromium, devices, type Page } from 'playwright'
import { build, preview } from 'vite'

const outDir = 'node_modules/.cache/dist-keyboard'
await build({ logLevel: 'error', build: { outDir, emptyOutDir: true } })
const server = await preview({ build: { outDir }, preview: { port: 5196, strictPort: true }, logLevel: 'error' })
const browser = await chromium.launch({ channel: 'chrome' })
const fails: string[] = []
const check = (ok: boolean, what: string) => {
  console.log(ok ? '  ok ' : '  MAL', what)
  if (!ok) fails.push(what)
}

/** El campo se ve entero, en la zona libre de teclado, y nada lo tapa. */
const visible = (p: Page, limit: number) =>
  p.evaluate((max) => {
    const el = document.activeElement as HTMLElement
    const b = el.getBoundingClientRect()
    const top = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)
    return el.tagName === 'INPUT' && b.top >= 0 && b.bottom <= max && top === el
  }, limit)

async function run(name: string, width: number, height: number, font: string, cardio: boolean) {
  console.log(name)
  const ctx = await browser.newContext({ ...devices['Pixel 7'], viewport: { width, height }, locale: 'es-ES', serviceWorkers: 'block' })
  await ctx.route((u) => u.hostname !== 'localhost', (r) => r.abort())
  const p = await ctx.newPage()
  p.setDefaultTimeout(8000)
  await p.goto('http://localhost:5196/')
  await p.addStyleTag({ content: `html{font-size:${font}!important}` })
  await p.getByRole('button', { name: /Yoli/ }).click()
  await p.getByRole('button', { name: 'Empezar' }).click()
  if (cardio) {
    await p.getByRole('button', { name: 'Añadir otro ejercicio' }).click()
    // El buscador del catálogo: se ve lo que se escribe y al menos el primer resultado.
    await p.locator('.chooser__search').tap()
    await p.waitForTimeout(200)
    await p.keyboard.type('cardio')
    await p.waitForTimeout(200)
    const lim = Math.round(height * 0.5)
    check(await visible(p, lim), 'buscador: se ve mientras se escribe')
    check(await p.locator('.pick').first().evaluate((el, m) => el.getBoundingClientRect().top < m, lim), 'buscador: asoma el primer resultado')
    await p.waitForTimeout(500)
    await p.getByRole('radio', { name: 'Cardio' }).click()
    await p.waitForTimeout(500)
    await p.locator('.pick').first().click()
  }
  const free = Math.round(height * 0.5)
  const field = (l: string) => p.locator('.set--open').getByRole('group', { name: l })
  for (const [label, text] of cardio ? [['Duración', '31'], ['Velocidad', '5,5'], ['Inclinación', '2,5']] : [['Peso', '42,5'], ['Repes', '9']]) {
    // Desde donde peor cae: el número pegado al borde de abajo de la pantalla.
    await field(label).locator('.stepper__value').evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().bottom - innerHeight + 130))
    await field(label).locator('.stepper__value').tap()
    check(await visible(p, free), `${label}: se ve aunque el teclado tape media pantalla`)
    await p.setViewportSize({ width, height: free })
    await p.waitForTimeout(150)
    check(await visible(p, free), `${label}: se ve si la pantalla se encoge`)
    await p.keyboard.type(text)
    // Un botón con el campo abierto: el toque tiene que contar.
    await field(label).getByRole('button', { name: /^Subir/ }).tap()
    await p.setViewportSize({ width, height })
    await p.waitForTimeout(500)
    const shown = await field(label).locator('.stepper__num').innerText()
    check(shown !== text && shown !== '0', `${label}: escribir ${text} y tocar + suma (${shown})`)
    check(await p.locator('.bottombar').isVisible(), `${label}: al acabar vuelve la barra de abajo`)
  }
  // Cerrar el teclado con el gesto de atrás: Android deja el campo activo, pero todo vuelve a su sitio.
  const last0 = field(cardio ? 'Inclinación' : 'Repes')
  await last0.locator('.stepper__value').tap()
  await p.setViewportSize({ width, height: free })
  await p.waitForTimeout(150)
  await p.keyboard.type('7')
  await p.setViewportSize({ width, height })
  await p.waitForTimeout(600)
  check((await last0.locator('.stepper__num').innerText()) === '7' && (await p.locator('.bottombar').isVisible()), 'cerrar el teclado con el gesto de atrás guarda y devuelve la barra')
  check((await p.evaluate(() => document.documentElement.scrollWidth)) <= width, 'nada se sale por los lados')
  // Doble toque en el número: el segundo no puede caer en lo que haya quedado debajo.
  const num = last0.locator('.stepper__value')
  await num.evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().bottom - innerHeight + 130))
  const b = (await num.boundingBox())!
  await p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2)
  await p.waitForTimeout(150)
  await p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2)
  await p.waitForTimeout(200)
  check((await p.evaluate(() => document.activeElement?.tagName)) === 'INPUT' && (await p.locator('.set--done').count()) === 0, 'un doble toque en el número no pulsa otro botón')
  // Al acabar, la página no se mueve: tocar + otra vez en el mismo sitio sigue siendo el mismo +.
  const plus = last0.getByRole('button', { name: /^Subir/ })
  await plus.tap()
  await p.waitForTimeout(50)
  const before = (await plus.boundingBox())!.y
  await p.waitForTimeout(700)
  check(Math.abs((await plus.boundingBox())!.y - before) < 2, 'al terminar de escribir la página no salta')
  const last = field(cardio ? 'Inclinación' : 'Repes')
  const typed = cardio ? last : field('Peso')
  await typed.locator('.stepper__value').tap()
  await typed.getByRole('textbox').fill(cardio ? '8' : '60')
  await p.locator('.set--open .set__done').tap()
  await p.waitForTimeout(500)
  check((await p.locator('.set--done').count()) === 1, 'escribir y tocar «Hecho» sin cerrar el teclado marca la serie')
  if (!cardio) check((await p.locator('.set__summary').allInnerTexts()).every((t) => t.startsWith('60')) && (await field('Peso').locator('.stepper__num').innerText()) === '60', 'y el peso escrito pasa a las series siguientes')
  await ctx.close()
}

try {
  await Promise.all([run('Fuerza, 360x800', 360, 800, '100%', false), run('Cinta, 412x915', 412, 915, '100%', true), run('Cinta, móvil bajo y letra grande', 360, 640, '130%', true)])
} finally {
  await browser.close()
  server.httpServer.close()
}
console.log(fails.length ? `\n${fails.length} fallo(s)` : '\nTodo bien.')
process.exit(fails.length ? 1 : 0)
