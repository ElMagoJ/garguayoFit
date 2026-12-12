/**
 * Genera los PNG del icono a partir de public/icons/favicon.svg usando el Chrome instalado.
 * Uso: npm run icons
 */
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const svg = readFileSync(resolve('public/icons/favicon.svg'), 'utf8')
const targets = [
  { file: 'icon-192.png', size: 192, maskable: false },
  { file: 'icon-512.png', size: 512, maskable: false },
  { file: 'maskable-512.png', size: 512, maskable: true },
]

const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage()
for (const t of targets) {
  // Maskable: fondo a sangre y el dibujo dentro de la zona segura (80 %).
  const inner = t.maskable ? svg.replace(/(<rect[^>]*?)rx="\d+"/, '$1rx="0"') : svg
  const scale = t.maskable ? 0.8 : 1
  await page.setViewportSize({ width: t.size, height: t.size })
  await page.setContent(`<html><body style="margin:0;background:${t.maskable ? '#1B1C20' : 'transparent'}">
    <div style="width:${t.size}px;height:${t.size}px;display:grid;place-items:center">
      <div style="width:${t.size * scale}px;height:${t.size * scale}px">${inner.replace('<svg ', '<svg width="100%" height="100%" ')}</div>
    </div></body></html>`)
  await page.screenshot({ path: resolve('public/icons', t.file), omitBackground: !t.maskable })
  console.log('ok', t.file)
}
await browser.close()
