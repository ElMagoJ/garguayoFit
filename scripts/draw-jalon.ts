/**
 * Dibuja la animación del jalón en máquina de discos (de cara a la máquina), porque no hay ninguna libre.
 *   npx tsx scripts/draw-jalon.ts   → content/media/gifs/jalon-divergente-maquina.gif  (necesita ffmpeg)
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'

type P = [number, number]
const PIVOT: P = [424, 150]
const SHOULDER: P = [166, 172]
const UPPER = 66
const FORE = 64
const TOP: P = [212, 54] // agarre arriba
const r = Math.hypot(TOP[0] - PIVOT[0], TOP[1] - PIVOT[1])
const A0 = Math.atan2(TOP[1] - PIVOT[1], TOP[0] - PIVOT[0]) // arriba
const A1 = -Math.PI - Math.asin(22 / r) // abajo, a la altura del hombro

/** Codo por debajo de la línea hombro-mano. */
function elbow([sx, sy]: P, [hx, hy]: P): P {
  const d = Math.min(Math.hypot(hx - sx, hy - sy), UPPER + FORE - 0.5)
  const a = (UPPER ** 2 - FORE ** 2 + d ** 2) / (2 * d)
  const h = Math.sqrt(Math.max(0, UPPER ** 2 - a ** 2))
  const ux = (hx - sx) / d
  const uy = (hy - sy) / d
  return [sx + ux * a - uy * h, sy + uy * a + ux * h]
}

function frame(t: number): string {
  const ang = A0 + (A1 - A0) * t
  const deg = ((ang - A0) * 180) / Math.PI
  const hand: P = [PIVOT[0] + r * Math.cos(ang), PIVOT[1] + r * Math.sin(ang)]
  const el = elbow(SHOULDER, hand)
  const [px, py] = PIVOT
  const lever = (c: string) => `
    <g transform="rotate(${deg} ${px} ${py})" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path d="M${px + 78} ${py + 34} L${px} ${py} L${px - 92} ${py - 66} L${TOP[0] + 6} ${TOP[1] - 4}" stroke="${c}" stroke-width="15"/>
      <path d="M${TOP[0] + 22} ${TOP[1] - 5} L${TOP[0] - 14} ${TOP[1] + 1}" stroke="#15161a" stroke-width="17"/>
    </g>`
  const disc = (dx: number, dy: number, o: string) => `
    <g transform="rotate(${deg} ${px} ${py}) translate(${px + 78 + dx} ${py + 34 + dy})">
      <circle r="45" fill="${o}"/><circle r="31" fill="none" stroke="#4a4d55" stroke-width="4"/><circle r="9" fill="#b9bdc6"/></g>`
  const arm = (dx: number, dy: number, skin: string, sleeve: string) => {
    const mid: P = [SHOULDER[0] + (el[0] - SHOULDER[0]) * 0.5, SHOULDER[1] + (el[1] - SHOULDER[1]) * 0.5]
    return `<g transform="translate(${dx} ${dy})" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path d="M${SHOULDER} L${el} L${hand}" stroke="${skin}" stroke-width="21"/>
      <path d="M${SHOULDER} L${mid}" stroke="${sleeve}" stroke-width="28"/>
      <circle cx="${hand[0]}" cy="${hand[1]}" r="13" fill="${skin}"/></g>`
  }
  const steel = '#9aa0ab'
  return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="427" viewBox="0 0 640 427">
    <rect width="640" height="427" fill="#33363d"/><rect y="384" width="640" height="43" fill="#26282d"/>
    <g transform="translate(16 -10)"><g opacity=".55">${lever('#7d828d')}</g>${disc(0, 0, '#1c1d21')}</g>
    ${arm(12, -8, '#b9805f', '#a69d3f')}
    <g fill="none" stroke="${steel}" stroke-width="17" stroke-linecap="round" stroke-linejoin="round">
      <path d="M92 384 H520"/><path d="M500 382 L${px} ${py} L372 382"/><path d="M400 262 L470 262" stroke-width="12"/>
      <path d="M160 382 L160 322"/><path d="M200 382 C214 330 236 286 290 278 L392 290" /><path d="M268 284 L258 248" stroke-width="12"/>
    </g>
    <rect x="104" y="306" width="112" height="19" rx="9" fill="#15161a"/>
    <g fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path d="M168 288 L272 292 L262 366" stroke="#d79a76" stroke-width="30"/>
      <path d="M168 286 L250 291" stroke="#1d1e22" stroke-width="40"/>
      <path d="M258 372 L292 374" stroke="#f4f2ea" stroke-width="20"/>
      <path d="M165 186 L165 274" stroke="#ddd25e" stroke-width="56"/>
      <path d="M168 150 L170 128" stroke="#d79a76" stroke-width="20"/>
    </g>
    <circle cx="174" cy="106" r="27" fill="#d79a76"/>
    <path d="M147 110 C142 72 176 66 200 88 C188 90 176 92 168 94 C166 104 160 112 154 118 Z" fill="#2b211d"/>
    <circle cx="253" cy="250" r="21" fill="#15161a"/><circle cx="253" cy="250" r="7" fill="#4a4d55"/>
    ${lever('#c3c8d1')}${disc(0, 0, '#111216')}
    <circle cx="${px}" cy="${py}" r="13" fill="#e4e7ec"/><circle cx="${px}" cy="${py}" r="5" fill="#33363d"/>
    ${arm(0, 0, '#d79a76', '#ddd25e')}
  </svg>`
}

const FPS = 15
const ease = (x: number) => x * x * (3 - 2 * x)
const ramp = (n: number) => Array.from({ length: n }, (_, i) => ease((i + 1) / n))
const down = ramp(15)
const ts = [...Array(8).fill(0), ...down, ...Array(6).fill(1), ...down.map((x) => 1 - x)] as number[]

const dir = mkdtempSync(join(tmpdir(), 'jalon-'))
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 640, height: 427 } })
for (const [i, t] of ts.entries()) {
  await page.setContent(`<style>body{margin:0}svg{display:block}</style>${frame(t)}`)
  await page.screenshot({ path: join(dir, `${String(i).padStart(2, '0')}.png`) })
}
await browser.close()
const out = join(import.meta.dirname, '../content/media/gifs/jalon-divergente-maquina.gif')
execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(FPS), '-i', join(dir, '%02d.png'), '-vf', 'split[a][b];[a]palettegen=max_colors=64[p];[b][p]paletteuse=dither=none', '-loop', '0', out])
rmSync(dir, { recursive: true })
