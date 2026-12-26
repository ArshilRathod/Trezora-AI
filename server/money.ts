// Deterministic monetary rounding helpers (ROUND_HALF_UP, matching Python Decimal).

export function toNum(value: number | string | null | undefined): number {
  if (value === null || value === undefined || value === '') return 0
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) ? n : 0
}

export function roundMoney(value: number | string | null | undefined): number {
  const n = toNum(value)
  const sign = n < 0 ? -1 : 1
  // Add tiny epsilon before floor to avoid IEEE-754 drift (e.g., 1.005 * 100 = 100.49999999999999)
  const absRounded = Math.floor(Math.abs(n) * 100 + 0.5 + 1e-12) / 100
  return sign * absRounded
}

export function roundTo(value: number | string | null | undefined, decimals: number): number {
  const n = toNum(value)
  const sign = n < 0 ? -1 : 1
  const factor = Math.pow(10, decimals)
  return (sign * Math.floor(Math.abs(n) * factor + 0.5 + 1e-12)) / factor
}

export function addDaysISO(baseIso: string, offsetDays: number): string {
  const [y, m, d] = baseIso.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + offsetDays))
  return dt.toISOString().slice(0, 10)
}

export function formatMoney(n: number): string {
  return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export function formatMoneyInt(n: number): string {
  return n.toLocaleString('en-US', { maximumFractionDigits: 0 })
}

export function formatSigned(n: number, decimals = 2): string {
  const sign = n >= 0 ? '+' : ''
  return `${sign}${n.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`
}
