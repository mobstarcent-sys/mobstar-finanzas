import { METHOD_LABEL, TYPE_LABEL } from './labels'
import { daysInMonth, foldText, parseMonth } from './money'
import { MARGIN_TARGETS, type Category, type Movement, type ProductCategory, type WalletId } from './types'

export type FixedCostStatus = 'ok' | 'no-income' | 'over'

export type MarginStatus = 'none' | 'below-cost' | 'low' | 'meets' | 'open'

export interface MovementQuery {
  month: string | null
  categoryId: string | null
  text: string
  wallet?: WalletId | null
}

export interface MonthSummary {
  ingresos: number
  gastos: number
  ganancia: number
  byCategory: { categoryId: string; cents: number }[]
}

const BAR_COLORS = ['#1F8A5B', '#2BB3C0', '#C4922A', '#3D6B58', '#1A6E78', '#8A6A2F']

export function colorForKey(key: string): string {
  let hash = 0
  for (let i = 0; i < key.length; i += 1) hash = (hash * 31 + key.charCodeAt(i)) >>> 0
  return BAR_COLORS[hash % BAR_COLORS.length] ?? BAR_COLORS[0]
}

export function dailySetAsideCents(targetCents: number, ym: string): number {
  const parsed = parseMonth(ym)
  if (!parsed || targetCents <= 0) return 0
  return Math.round(targetCents / daysInMonth(parsed.year, parsed.monthIndex0))
}

export function weeklySetAsideCents(targetCents: number, ym: string): number {
  const parsed = parseMonth(ym)
  if (!parsed || targetCents <= 0) return 0
  return Math.round((targetCents * 7) / daysInMonth(parsed.year, parsed.monthIndex0))
}

export function profitAfterEnvelopes(incomeCents: number, targetCents: number): number {
  return incomeCents - targetCents
}

/**
 * A red warning only when this month already has income and the envelopes
 * still cost more than that. With no income yet, the UI stays calm.
 */
export function fixedCostStatus(incomeCents: number, targetCents: number): FixedCostStatus {
  if (targetCents <= 0) return 'ok'
  if (incomeCents <= 0) return 'no-income'
  if (targetCents > incomeCents) return 'over'
  return 'ok'
}

export function isSavingsEnvelope(name: string): boolean {
  return foldText(name).includes('ahorro')
}

export function marginRatio(unitCostCents: number, targetPriceCents: number): number | null {
  if (targetPriceCents <= 0) return null
  return (targetPriceCents - unitCostCents) / targetPriceCents
}

export function marginStatus(category: ProductCategory, ratio: number | null): MarginStatus {
  if (ratio == null) return 'none'
  if (ratio < 0) return 'below-cost'
  const target = MARGIN_TARGETS[category]
  if (target == null) return 'open'
  return ratio < target ? 'low' : 'meets'
}

export function totalCostCents(pieces: number, unitCostCents: number): number {
  return pieces * unitCostCents
}

export function monthsEndingAt(endMonth: string, count: number): string[] {
  const parsed = parseMonth(endMonth)
  if (!parsed || count < 1) return []
  const months: string[] = []
  for (let i = count - 1; i >= 0; i -= 1) {
    const date = new Date(parsed.year, parsed.monthIndex0 - i, 1)
    months.push(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`)
  }
  return months
}

export function summarizeMonth(movements: Movement[], month: string): MonthSummary {
  let ingresos = 0
  let gastos = 0
  const map = new Map<string, number>()
  for (const movement of movements) {
    if (!movement.date.startsWith(month)) continue
    if (movement.kind === 'ajuste') continue
    if (movement.type === 'ingreso') ingresos += movement.amountCents
    else {
      gastos += movement.amountCents
      map.set(movement.categoryId, (map.get(movement.categoryId) ?? 0) + movement.amountCents)
    }
  }
  const byCategory = [...map.entries()]
    .map(([categoryId, cents]) => ({ categoryId, cents }))
    .sort((a, b) => b.cents - a.cents || a.categoryId.localeCompare(b.categoryId))
  return { ingresos, gastos, ganancia: ingresos - gastos, byCategory }
}

export function monthTrend(
  movements: Movement[],
  endMonth: string,
  count = 6,
): { month: string; ingresos: number; gastos: number }[] {
  return monthsEndingAt(endMonth, count).map((month) => {
    const summary = summarizeMonth(movements, month)
    return { month, ingresos: summary.ingresos, gastos: summary.gastos }
  })
}

export function savingsAssignedCents(
  envelopes: { id: string; name: string }[],
  assignments: { envelopeId: string; month: string; amountCents: number }[],
  month: string,
): number | null {
  const ids = new Set(envelopes.filter((envelope) => isSavingsEnvelope(envelope.name)).map((e) => e.id))
  if (ids.size === 0) return null
  let sum = 0
  for (const assignment of assignments) {
    if (assignment.month === month && ids.has(assignment.envelopeId)) sum += assignment.amountCents
  }
  return sum
}

export function savingsRate(incomeCents: number, savedCents: number | null): number | null {
  if (savedCents == null || incomeCents <= 0) return null
  return savedCents / incomeCents
}

export function filterMovements(
  movements: Movement[],
  categories: Category[],
  query: MovementQuery,
): Movement[] {
  const text = foldText(query.text)
  const names = new Map(categories.map((category) => [category.id, category.name]))
  return movements
    .filter((movement) => {
      if (query.wallet && movement.wallet !== query.wallet) return false
      if (query.month && !movement.date.startsWith(query.month)) return false
      if (query.categoryId && movement.categoryId !== query.categoryId) return false
      if (!text) return true
      const haystack = foldText(
        [
          movement.concept,
          movement.note,
          names.get(movement.categoryId) ?? '',
          METHOD_LABEL[movement.method],
          TYPE_LABEL[movement.type],
        ].join(' '),
      )
      return haystack.includes(text)
    })
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
}

export function groupByDate(movements: Movement[]): { date: string; items: Movement[] }[] {
  const groups: { date: string; items: Movement[] }[] = []
  for (const movement of movements) {
    const last = groups[groups.length - 1]
    if (!last || last.date !== movement.date) groups.push({ date: movement.date, items: [movement] })
    else last.items.push(movement)
  }
  return groups
}

export function activeCategories(categories: Category[], type?: Movement['type']): Category[] {
  return categories
    .filter((category) => !category.archived && (type == null || category.type === type))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'es-MX'))
}

export function pickCategory(
  categories: Category[],
  type: Movement['type'],
  preferred?: string,
): string {
  const active = activeCategories(categories, type)
  if (preferred && active.some((category) => category.id === preferred)) return preferred
  return active[0]?.id ?? ''
}

export function categoryName(categories: Category[], id: string): string {
  return categories.find((category) => category.id === id)?.name ?? 'Categoría borrada'
}

export function assignmentId(envelopeId: string, month: string): string {
  return `${envelopeId}:${month}`
}

export function assignmentAmount(
  assignments: { envelopeId: string; month: string; amountCents: number }[],
  envelopeId: string,
  month: string,
): number {
  return (
    assignments.find((row) => row.envelopeId === envelopeId && row.month === month)?.amountCents ?? 0
  )
}
