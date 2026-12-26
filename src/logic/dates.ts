/** Clave del día local (AAAA-MM-DD) de un instante en ms. */
export function dayKey(ms: number): string {
  const d = new Date(ms)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export const sameDay = (a: number, b: number) => dayKey(a) === dayKey(b)

const dateFmt = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })
const dateYearFmt = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

/** "jueves, 10 de diciembre" → "Jueves 10 de diciembre" (con el año si no es este). */
export function longDate(ms: number, now = Date.now()): string {
  const sameYear = new Date(ms).getFullYear() === new Date(now).getFullYear()
  const s = (sameYear ? dateFmt : dateYearFmt).format(new Date(ms)).replace(',', '')
  return s.charAt(0).toUpperCase() + s.slice(1)
}

/** Días de calendario entre dos instantes: de las 18:00 de un día a las 10:00 del siguiente va uno. */
export function calendarDays(from: number, to: number): number {
  const startOf = (t: number) => new Date(t).setHours(0, 0, 0, 0)
  return Math.round((startOf(to) - startOf(from)) / 86_400_000)
}

/** "Hoy", "Ayer" o "Hace N días" / fecha. */
export function relativeDay(ms: number, now = Date.now()): string {
  const days = calendarDays(ms, now)
  if (days <= 0) return 'Hoy'
  if (days === 1) return 'Ayer'
  if (days < 7) return `Hace ${days} días`
  return longDate(ms, now)
}

const shortFmt = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' })

/** Corto, para junto a la serie: "hoy", "ayer", "hace 7 días" (hasta un mes) o "5 dic". */
export function shortAgo(ms: number, now = Date.now()): string {
  const days = calendarDays(ms, now)
  if (days <= 0) return 'hoy'
  if (days === 1) return 'ayer'
  if (days <= 31) return `hace ${days} días`
  return shortFmt.format(new Date(ms)).replace('.', '')
}
