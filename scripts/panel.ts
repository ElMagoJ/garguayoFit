/** El panel en modo demo, en Chrome: guardar sin perder nada, borradores, ventanas y ancho de pantalla. */
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { build, preview } from 'vite'

const outDir = 'node_modules/.cache/dist-panel'
await build({ logLevel: 'error', build: { outDir, emptyOutDir: true } })
const server = await preview({ build: { outDir }, preview: { port: 5197, strictPort: true }, logLevel: 'error' })
const browser = await chromium.launch({ channel: 'chrome' })
mkdirSync('.tmp/panel', { recursive: true })
const fails: string[] = []
const check = (ok: boolean, what: string) => {
  console.log(ok ? '  ok ' : '  MAL', what)
  if (!ok) fails.push(what)
}
const url = 'http://localhost:5197/dashboard.html?demo'

try {
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 }, locale: 'es-ES', serviceWorkers: 'block' })
  const outside: string[] = []
  await ctx.route((u) => u.hostname !== 'localhost', (r) => (outside.push(r.request().url()), r.abort()))
  await ctx.addInitScript(() => localStorage.setItem('garguayofit:githubToken', 'clave-inventada'))
  const p = await ctx.newPage()
  p.setDefaultTimeout(8000)
  p.on('pageerror', (e) => fails.push(`Página: ${e.message}`))
  p.on('dialog', (d) => d.accept())
  const tab = (name: string) => p.getByRole('navigation', { name: 'Secciones' }).getByRole('button', { name }).click()
  await p.goto(url)
  const enter = p.getByRole('button', { name: 'Entrar con Google' })
  await enter.or(p.locator('.tabs')).first().waitFor()
  if (await enter.isVisible()) await enter.click()
  await tab('Rutinas')

  console.log('Rutinas')
  const series = (i: number) => p.getByRole('spinbutton', { name: 'Series' }).nth(i)
  const save = p.getByRole('button', { name: /^Guardar/ })
  await series(0).fill('5')
  await save.click()
  await p.getByText(/Guardado\./).waitFor()
  check((await series(0).inputValue()) === '5', 'lo guardado se queda en pantalla')
  await series(1).fill('4')
  await save.click()
  await p.waitForTimeout(800)
  check((await series(0).inputValue()) === '5' && (await series(1).inputValue()) === '4', 'guardar otra cosa justo después no pisa lo anterior')
  await series(2).fill('7')
  await tab('Resumen')
  await tab('Rutinas')
  check((await series(2).inputValue()) === '7', 'lo que no se ha guardado sigue ahí al cambiar de pestaña')
  await series(2).fill('99')
  const err = await p.locator('.banner--error').innerText()
  check(/entre 1 y 10/.test(err) && !/"sets"|press-inclinado/.test(err), `el error se entiende: ${err}`)
  await p.getByRole('button', { name: 'Descartar cambios' }).click()
  const add = p.getByRole('button', { name: /^\+ Añadir ejercicio/ })
  await add.click()
  await p.getByRole('dialog').waitFor()
  await p.screenshot({ path: '.tmp/panel/elegir.png' })
  await p.keyboard.press('Escape')
  await p.waitForTimeout(150)
  check((await p.getByRole('dialog').count()) === 0 && (await add.evaluate((el) => el === document.activeElement)), 'Escape cierra la ventana y el foco vuelve al botón')
  await add.click()
  await p.mouse.click(8, 450)
  await p.waitForTimeout(150)
  check((await p.getByRole('dialog').count()) === 0, 'pulsar fuera cierra el buscador de ejercicios')
  await p.screenshot({ path: '.tmp/panel/rutinas.png' })

  console.log('Catálogo')
  await tab('Catálogo')
  await p.locator('.cat__row').first().click()
  const name = p.getByLabel('Nombre (lo que leen)')
  await name.fill('Nombre nuevo')
  await save.click()
  await p.getByLabel('Nota', { exact: true }).fill('nota 2')
  await save.click()
  await p.waitForTimeout(800)
  check((await name.inputValue()) === 'Nombre nuevo' && (await p.getByLabel('Nota', { exact: true }).inputValue()) === 'nota 2', 'guardar nombre y luego nota conserva los dos')
  await name.click()
  await p.keyboard.type('x'.repeat(130))
  check((await name.inputValue()).length === 120, 'el nombre no deja pasar de lo que admite el móvil')
  await name.fill('')
  await save.click()
  check(await p.locator('.banner--error').isVisible(), 'sin nombre se avisa en vez de guardarse')
  await p.getByRole('button', { name: 'Descartar', exact: true }).click()
  await p.screenshot({ path: '.tmp/panel/catalogo.png' })
  await p.getByRole('button', { name: 'Cambiar foto o animación' }).click()
  check(await p.getByRole('dialog').getByRole('button', { name: 'Guardar y publicar' }).isDisabled(), 'en la demo no se puede publicar')
  await p.screenshot({ path: '.tmp/panel/animacion.png' })
  await p.keyboard.press('Escape')
  await p.getByRole('button', { name: '+ Nuevo ejercicio' }).click()
  await p.getByRole('dialog').waitFor()
  await p.keyboard.press('Escape')
  check((await p.getByRole('dialog').count()) === 0, 'Escape cierra «Nuevo ejercicio»')
  check(!outside.some((u) => u.includes('api.github.com')), 'la demo no habla con GitHub')

  console.log('Anchos')
  for (const w of [1360, 1024, 390]) {
    await p.setViewportSize({ width: w, height: 850 })
    for (const t of ['Resumen', 'Por ejercicio', 'Por persona', 'Rutinas', 'Catálogo', 'Enlaces']) {
      await tab(t)
      await p.waitForTimeout(150)
      const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
      check(over <= 0, `${t} a ${w} px${over > 0 ? `: se sale ${over} px` : ''}`)
      if (w !== 1024) await p.screenshot({ path: `.tmp/panel/${w}-${t.replace(/ /g, '-')}.png` })
    }
  }
} catch (e) {
  fails.push(`Error: ${(e as Error).message.split('\n').slice(0, 3).join(' ')}`)
} finally {
  await browser.close()
  server.httpServer.close()
}
console.log(fails.length ? `\n${fails.length} fallo(s):\n- ${fails.join('\n- ')}` : '\nTodo bien.')
process.exit(fails.length ? 1 : 0)
