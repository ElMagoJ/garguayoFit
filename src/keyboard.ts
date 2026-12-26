/**
 * Que el teclado del móvil nunca tape lo que se escribe.
 *
 * No se fía de que la página se encoja al abrirse el teclado (depende del móvil y de si la app está
 * instalada): al empezar a escribir, el campo sube al tercio de arriba, donde ningún teclado llega.
 * Mientras tanto se esconde la barra de abajo y hay hueco de sobra para poder subir el último campo.
 */
const TYPING = 'is-typing'
const NOT_TEXT = ['checkbox', 'radio', 'button', 'submit', 'file', 'range', 'color']

const isText = (el: unknown): el is HTMLElement =>
  el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && !NOT_TEXT.includes(el.type))

export function keepFieldVisible() {
  const root = document.documentElement
  let pressed = false
  let timer = 0

  const lift = (field: HTMLElement) => {
    const height = window.innerHeight
    // Ya se ve entero en la parte de arriba: no se mueve nada.
    const box = field.getBoundingClientRect()
    if (box.top >= 0 && box.bottom <= height * 0.42) return
    // En los números sube el bloque entero, para que se vea también qué se está escribiendo.
    const host = field.closest<HTMLElement>('.stepper') ?? field
    host.style.scrollMarginTop = `${Math.round(height * 0.16)}px`
    host.scrollIntoView({ block: 'start', behavior: 'instant' })
  }

  // Se espera un poco (y a que se levante el dedo): si la página se recolocase entre que se toca un
  // botón y se suelta, el toque se perdería.
  const settle = () => {
    window.clearTimeout(timer)
    timer = window.setTimeout(() => {
      if (!pressed && !isText(document.activeElement)) root.classList.remove(TYPING)
    }, 350)
  }

  document.addEventListener('focusin', (e) => {
    if (!isText(e.target)) return
    window.clearTimeout(timer)
    root.classList.add(TYPING)
    lift(e.target)
  })
  document.addEventListener('focusout', settle)
  document.addEventListener('pointerdown', () => (pressed = true), true)
  for (const type of ['pointerup', 'pointercancel'] as const)
    document.addEventListener(
      type,
      () => {
        pressed = false
        if (root.classList.contains(TYPING)) settle()
      },
      true,
    )
  // El teclado se acaba de abrir, o ha cambiado de tamaño.
  window.visualViewport?.addEventListener('resize', () => {
    if (isText(document.activeElement)) lift(document.activeElement)
  })
}
