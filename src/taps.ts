/**
 * Doble toque: quien toca dos veces seguidas por costumbre no debe pulsar el botón que aparezca debajo
 * en la pantalla siguiente (p. ej. «Cambiar de persona» y, sin querer, otra persona). Se ignora un clic
 * que llega enseguida, en el mismo sitio y sobre un botón distinto. Los + y − no pasan por aquí.
 */
const GAP_MS = 450
const NEAR_PX = 40

export function ignoreDoubleTaps() {
  let last: { at: number; x: number; y: number; on: Element | null } | null = null
  document.addEventListener(
    'click',
    (e) => {
      // Teclado, lector de pantalla o clic del propio código.
      if (e.detail === 0) return
      const on = e.target instanceof Element ? (e.target.closest('button, a, input') ?? e.target) : null
      const now = e.timeStamp // cuándo se tocó, aunque el móvil vaya lento y lo atienda tarde
      if (last && now - last.at < GAP_MS && on !== last.on && Math.hypot(e.clientX - last.x, e.clientY - last.y) < NEAR_PX) {
        e.preventDefault()
        e.stopPropagation()
        return
      }
      last = { at: now, x: e.clientX, y: e.clientY, on }
    },
    true,
  )
}
