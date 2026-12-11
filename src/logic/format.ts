const kgFmt = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 })

/** 22.5 → "22,5" */
export const fmtKg = (kg: number) => kgFmt.format(kg)

/** Redondeo para evitar 0.1 + 0.2 al sumar incrementos. */
export const roundKg = (kg: number) => Math.round(kg * 100) / 100
