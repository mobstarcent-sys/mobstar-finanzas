export const HIDDEN_MONEY = '$ •••••'
export const MAX_CENTS = 99_999_999_99

const MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
]

export const MONTHS_SHORT = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
]

export function foldText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim()
}

export function todayISO(now = new Date()): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function currentMonth(now = new Date()): string {
  return todayISO(now).slice(0, 7)
}

export function parseMonth(ym: string): { year: number; monthIndex0: number } | null {
  const match = /^(\d{4})-(\d{2})$/.exec(ym)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  if (month < 1 || month > 12) return null
  return { year, monthIndex0: month - 1 }
}

export function daysInMonth(year: number, monthIndex0: number): number {
  return new Date(year, monthIndex0 + 1, 0).getDate()
}

export function shiftMonth(ym: string, delta: number): string {
  const parsed = parseMonth(ym)
  if (!parsed) return ym
  const date = new Date(parsed.year, parsed.monthIndex0 + delta, 1)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export function addDaysISO(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  return todayISO(new Date(y, (m ?? 1) - 1, (d ?? 1) + days))
}

export function formatMonthLabel(ym: string): string {
  const parsed = parseMonth(ym)
  if (!parsed) return ym
  const name = MONTHS[parsed.monthIndex0] ?? ym
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${parsed.year}`
}

export function formatMonthShort(ym: string): string {
  const parsed = parseMonth(ym)
  if (!parsed) return ym
  return MONTHS_SHORT[parsed.monthIndex0] ?? ym
}

export function formatDayLabel(iso: string, today = todayISO()): string {
  if (iso === today) return 'Hoy'
  if (iso === addDaysISO(today, -1)) return 'Ayer'
  const [y, m, d] = iso.split('-').map(Number)
  const name = MONTHS[(m ?? 1) - 1] ?? ''
  return `${d} ${name} ${y}`
}

export function isISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [y, m, d] = value.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
}

export function formatMXN(cents: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
  }).format(cents / 100)
}

export function formatPercent(ratio: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'percent',
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(ratio)
}

export function parseMoneyToCents(
  raw: string,
  options?: { allowZero?: boolean },
): number | null {
  let source = raw.trim().replace(/\s/g, '').replace(/\$/g, '').replace(/mxn/gi, '')
  if (!source || source.includes('-')) return null
  source = source.replace(/^\+/, '')

  const lastComma = source.lastIndexOf(',')
  const lastDot = source.lastIndexOf('.')
  if (lastComma !== -1 && lastDot !== -1) {
    const decimalSep = lastComma > lastDot ? ',' : '.'
    const thousandsSep = decimalSep === ',' ? '.' : ','
    source = source.split(thousandsSep).join('')
    source = source.replace(decimalSep, '.')
  } else if (lastComma !== -1 || lastDot !== -1) {
    const sep = lastComma !== -1 ? ',' : '.'
    const parts = source.split(sep)
    if (parts.length === 2 && parts[1] !== undefined && parts[1].length > 0 && parts[1].length <= 2) {
      source = `${parts[0]}.${parts[1]}`
    } else {
      source = parts.join('')
    }
  }

  if (!/^\d+(\.\d{1,2})?$/.test(source)) return null
  const [whole, frac = ''] = source.split('.')
  if (whole.length > 12) return null
  const cents = Number(whole) * 100 + Number(frac.padEnd(2, '0'))
  if (!Number.isSafeInteger(cents) || cents > MAX_CENTS) return null
  if (cents === 0 && !options?.allowZero) return null
  return cents
}

export function cleanLabel(value: string, max: number): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, max)
}
