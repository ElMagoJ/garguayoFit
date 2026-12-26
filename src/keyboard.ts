/**
 * Que el teclado del móvil nunca tape lo que se escribe.
 *
 * No se fía de que la página se encoja al abrirse el teclado (depende del móvil y de si la app está
 * instalada): al empezar a escribir, el campo sube al tercio de arriba, donde ningún teclado llega.
 * Mientras tanto se esconde la barra de abajo y hay hueco de sobra para poder subir el último campo.
 */
const TYPING = 'is-typing'
const ROOM = '--typing-room'
const NOT_TEXT = ['checkbox', 'radio', 'button', 'submit', 'file', 'range', 'color']

const isText = (el: unknown): el is HTMLElement =>
  el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && !NOT_TEXT.includes(el.type))

export function keepFieldVisible() {
  const root = document.documentElement
  const typing = () => root.classList.contains(TYPING)
  let pressed = false
  let timer = 0
  /** Hueco añadido al final de la página, en px. */
  let room = 0
  /** Alto de la pantalla sin teclado (el mayor visto con este ancho). */
  let full = { width: window.innerWidth, height: window.innerHeight }
  /** Alto visible más pequeño desde que se escribe: con el teclado abierto. */
  let smallest = Infinity
  /** Quien escribe ha movido la página a mano: no se le lleva la contraria. */
  let moved = false
  let tap = { x: 0, y: 0 }
  let liftedAt = -Infinity
  let swallow = false

  const measure = () => {
    const { innerWidth: width, innerHeight: height } = window
    full = width === full.width ? { width, height: Math.max(full.height, height) } : { width, height }
  }
  const setRoom = (px: number) => {
    room = px
    if (px > 0) root.style.setProperty(ROOM, `${px}px`)
    else root.style.removeProperty(ROOM)
  }
  /** Quita solo el hueco que queda fuera de la pantalla: así la página nunca da un salto. */
  const trimRoom = () => {
    if (room === 0 || typing()) return
    const spare = root.scrollHeight - full.height - window.scrollY
    if (spare > 0) setRoom(Math.max(0, Math.floor(room - spare)))
  }

  const lift = (field: HTMLElement) => {
    const height = window.innerHeight
    const box = field.getBoundingClientRect()
    // Ya se ve entero en la parte de arriba: no se mueve nada.
    if (box.top >= 0 && box.bottom <= height * 0.42) return
    // En los números sube el bloque entero, para que se vea también qué se está escribiendo.
    const host = field.closest<HTMLElement>('.stepper') ?? field
    host.style.scrollMarginTop = `${Math.round(height * 0.16)}px`
    host.scrollIntoView({ block: 'start', behavior: 'instant' })
    if (Math.abs(field.getBoundingClientRect().top - box.top) > 4) liftedAt = performance.now()
  }

  // Se espera un poco (y a que se levante el dedo): si la página se recolocase entre que se toca un
  // botón y se suelta, el toque se perdería.
  const settle = () => {
    window.clearTimeout(timer)
    timer = window.setTimeout(() => {
      if (pressed || isText(document.activeElement)) return
      root.classList.remove(TYPING)
      trimRoom()
    }, 350)
  }

  document.addEventListener('focusin', (e) => {
    if (!isText(e.target)) return
    window.clearTimeout(timer)
    measure()
    smallest = Infinity
    moved = false
    root.classList.add(TYPING)
    setRoom(Math.round(full.height * 0.8))
    lift(e.target)
  })
  document.addEventListener('focusout', settle)
  // La lista del buscador se acorta al escribir y puede bajar el campo.
  document.addEventListener('input', (e) => {
    if (isText(e.target) && !moved) lift(e.target)
  })

  document.addEventListener(
    'pointerdown',
    (e) => {
      // Doble toque en un número: la página ya ha subido y el segundo caería en otro botón.
      swallow =
        performance.now() - liftedAt < 450 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 40 && isText(document.activeElement) && e.target !== document.activeElement
      if (swallow) {
        e.preventDefault()
        e.stopPropagation()
        return
      }
      tap = { x: e.clientX, y: e.clientY }
      pressed = true
    },
    true,
  )
  // Sin mousedown no pierde el foco, y sin clic no se pulsa lo que haya debajo.
  for (const type of ['mousedown', 'click'] as const)
    document.addEventListener(
      type,
      (e) => {
        if (!swallow) return
        e.preventDefault()
        e.stopPropagation()
      },
      true,
    )
  for (const type of ['pointerup', 'pointercancel'] as const)
    document.addEventListener(
      type,
      () => {
        pressed = false
        if (typing()) settle()
      },
      true,
    )
  document.addEventListener('touchmove', () => (moved = true), { passive: true })
  window.addEventListener('scroll', trimRoom, { passive: true })

  const view = window.visualViewport
  view?.addEventListener('resize', () => {
    const sameWidth = window.innerWidth === full.width
    measure()
    const field = document.activeElement
    if (!isText(field)) return
    if (!sameWidth) smallest = Infinity
    smallest = Math.min(smallest, view.height)
    // El teclado se ha cerrado con el gesto de atrás: Android deja el campo activo. Se da por escrito.
    if (view.height > smallest + 120) field.blur()
    else if (!pressed && !moved) lift(field)
  })
}
