const kgFmt = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 })

/** 22.5 → "22,5" */
export const fmtKg = (kg: number) => kgFmt.format(kg)

/** Redondeo para evitar 0.1 + 0.2 al sumar incrementos. */
export const roundKg = (kg: number) => Math.round(kg * 100) / 100

/** "102,5" / "102.5" → 102.5. Vacío o no numérico → null. */
export function parseTyped(text: string, decimals: boolean): number | null {
  const t = text.trim().replace(',', '.')
  if (!/^\d+(\.\d*)?$|^\.\d+$/.test(t)) return null
  const n = Number(t)
  if (!Number.isFinite(n)) return null
  return decimals ? Math.round(n * 100) / 100 : Math.round(n)
}
