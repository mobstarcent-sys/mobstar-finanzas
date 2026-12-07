import { marginRatio } from './calc'
import { defaultCajaId } from './defaults'
import { PRODUCT_LABEL } from './labels'
import { cleanLabel, isISODate, MAX_CENTS, parseMonth } from './money'
import type {
  AppData,
  Caja,
  Category,
  CommissionRule,
  Cuadre,
  Debt,
  DebtPayment,
  Envelope,
  EnvelopeAssignment,
  Movement,
  MovementType,
  PaymentMethod,
  Payroll,
  ProductCategory,
  Purchase,
  RecurringPending,
  RecurringTemplate,
  Sale,
  SaleAllocation,
  ThemePreference,
  Transfer,
  Vendor,
} from './types'
import { PRODUCT_CATEGORIES } from './types'

export const BACKUP_APP = 'mobstar-finanzas'
export const BACKUP_VERSION = 2

export class BackupError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'BackupError'
  }
}

export interface BackupPreferences {
  hideAmounts: boolean
  theme: ThemePreference
  lastType: MovementType
  lastCategoryByType: Partial<Record<MovementType, string>>
  lastMethod: PaymentMethod
  activeWallet: 'negocio' | 'personal'
  salesGoalCents: number | null
  payPeriod: 'semanal' | 'quincenal'
  syncEnabled: boolean
}

export interface BackupV1 {
  app: typeof BACKUP_APP
  version: 1 | 2
  exportedAt: string
  categories: Category[]
  movements: Movement[]
  envelopes: Envelope[]
  assignments: EnvelopeAssignment[]
  purchases: Purchase[]
  cajas: Caja[]
  transfers: Transfer[]
  cuadres: Cuadre[]
  sales: Sale[]
  allocations: SaleAllocation[]
  debts: Debt[]
  debtPayments: DebtPayment[]
  vendors: Vendor[]
  commissionRules: CommissionRule[]
  payrolls: Payroll[]
  recurringTemplates: RecurringTemplate[]
  recurringPendings: RecurringPending[]
  preferences: BackupPreferences
}

const ID_RE = /^[A-Za-z0-9_:-]{1,80}$/

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isId(value: unknown): value is string {
  return typeof value === 'string' && ID_RE.test(value)
}

function isInt(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
}

function dedupe<T extends { id: string }>(rows: T[]): T[] {
  const map = new Map<string, T>()
  for (const row of rows) map.set(row.id, row)
  return [...map.values()]
}

function asCategory(raw: unknown): Category | null {
  if (!isRecord(raw) || !isId(raw.id)) return null
  if (raw.type !== 'ingreso' && raw.type !== 'gasto') return null
  if (typeof raw.name !== 'string' || typeof raw.archived !== 'boolean') return null
  if (!isInt(raw.sortOrder, 0, 10_000)) return null
  const name = cleanLabel(raw.name, 40)
  if (!name) return null
  return { id: raw.id, name, type: raw.type, archived: raw.archived, sortOrder: raw.sortOrder }
}

function asMovement(raw: unknown): Movement | null {
  if (!isRecord(raw) || !isId(raw.id) || !isId(raw.categoryId)) return null
  if (typeof raw.date !== 'string' || !isISODate(raw.date)) return null
  if (raw.type !== 'ingreso' && raw.type !== 'gasto') return null
  if (raw.method !== 'efectivo' && raw.method !== 'transferencia' && raw.method !== 'tarjeta') return null
  if (!isInt(raw.amountCents, 1, MAX_CENTS)) return null
  if (typeof raw.concept !== 'string' || typeof raw.note !== 'string') return null
  const now = Date.now()
  const createdAt = isInt(raw.createdAt, 0, 10_000_000_000_000) ? raw.createdAt : now
  const updatedAt = isInt(raw.updatedAt, 0, 10_000_000_000_000) ? raw.updatedAt : createdAt
  const wallet = raw.wallet === 'personal' || raw.wallet === 'negocio' ? raw.wallet : 'negocio'
  const kind = raw.kind === 'ajuste' || raw.kind === 'nomina' || raw.kind === 'operacion' ? raw.kind : 'operacion'
  const flow = raw.flow === 'in' || raw.flow === 'out' ? raw.flow : raw.type === 'ingreso' ? 'in' : 'out'
  return {
    id: raw.id,
    date: raw.date,
    type: raw.type,
    kind,
    flow,
    wallet,
    cajaId: isId(raw.cajaId) ? raw.cajaId : defaultCajaId(wallet, raw.method),
    categoryId: raw.categoryId,
    concept: cleanLabel(raw.concept, 120),
    amountCents: raw.amountCents,
    method: raw.method,
    note: raw.note.trim().slice(0, 500),
    saleId: isId(raw.saleId) ? raw.saleId : null,
    createdAt,
    updatedAt,
  }
}

function asEnvelope(raw: unknown): Envelope | null {
  if (!isRecord(raw) || !isId(raw.id) || typeof raw.name !== 'string') return null
  if (!isInt(raw.monthlyTargetCents, 0, MAX_CENTS) || !isInt(raw.sortOrder, 0, 10_000)) return null
  const name = cleanLabel(raw.name, 40)
  if (!name) return null
  const createdAt = isInt(raw.createdAt, 0, 10_000_000_000_000) ? raw.createdAt : Date.now()
  const wallet = raw.wallet === 'personal' || raw.wallet === 'negocio' ? raw.wallet : 'negocio'
  return { id: raw.id, wallet, name, monthlyTargetCents: raw.monthlyTargetCents, sortOrder: raw.sortOrder, createdAt }
}

function asAssignment(raw: unknown): EnvelopeAssignment | null {
  if (!isRecord(raw) || !isId(raw.id) || !isId(raw.envelopeId)) return null
  if (typeof raw.month !== 'string' || !parseMonth(raw.month)) return null
  if (!isInt(raw.amountCents, 0, MAX_CENTS)) return null
  const updatedAt = isInt(raw.updatedAt, 0, 10_000_000_000_000) ? raw.updatedAt : Date.now()
  return {
    id: raw.id,
    envelopeId: raw.envelopeId,
    month: raw.month,
    amountCents: raw.amountCents,
    updatedAt,
  }
}

function asPurchase(raw: unknown): Purchase | null {
  if (!isRecord(raw) || !isId(raw.id)) return null
  if (typeof raw.date !== 'string' || !isISODate(raw.date)) return null
  if (typeof raw.product !== 'string' || typeof raw.supplier !== 'string') return null
  if (typeof raw.category !== 'string' || !PRODUCT_CATEGORIES.includes(raw.category as ProductCategory)) {
    return null
  }
  if (!isInt(raw.pieces, 1, 100_000)) return null
  if (!isInt(raw.unitCostCents, 0, MAX_CENTS) || !isInt(raw.targetPriceCents, 0, MAX_CENTS)) return null
  const product = cleanLabel(raw.product, 120)
  if (!product) return null
  const createdAt = isInt(raw.createdAt, 0, 10_000_000_000_000) ? raw.createdAt : Date.now()
  const updatedAt = isInt(raw.updatedAt, 0, 10_000_000_000_000) ? raw.updatedAt : createdAt
  const wallet = raw.wallet === 'personal' || raw.wallet === 'negocio' ? raw.wallet : 'negocio'
  return {
    id: raw.id,
    wallet,
    date: raw.date,
    product,
    category: raw.category as ProductCategory,
    pieces: raw.pieces,
    unitCostCents: raw.unitCostCents,
    supplier: cleanLabel(raw.supplier, 120),
    targetPriceCents: raw.targetPriceCents,
    createdAt,
    updatedAt,
  }
}

function asCaja(raw: unknown): Caja | null {
  if (!isRecord(raw) || !isId(raw.id) || typeof raw.name !== 'string') return null
  if (raw.wallet !== 'negocio' && raw.wallet !== 'personal') return null
  if (raw.kind !== 'efectivo' && raw.kind !== 'banco' && raw.kind !== 'tarjeta' && raw.kind !== 'otro') return null
  if (!isInt(raw.openingCents, 0, MAX_CENTS) || typeof raw.archived !== 'boolean' || !isInt(raw.sortOrder, 0, 10_000)) return null
  const name = cleanLabel(raw.name, 40)
  if (!name) return null
  return { id: raw.id, wallet: raw.wallet, name, kind: raw.kind, openingCents: raw.openingCents, archived: raw.archived, sortOrder: raw.sortOrder }
}

function asTransfer(raw: unknown): Transfer | null {
  if (!isRecord(raw) || !isId(raw.id) || !isId(raw.fromCajaId) || !isId(raw.toCajaId)) return null
  if (typeof raw.date !== 'string' || !isISODate(raw.date)) return null
  if ((raw.fromWallet !== 'negocio' && raw.fromWallet !== 'personal') || (raw.toWallet !== 'negocio' && raw.toWallet !== 'personal')) return null
  if (!isInt(raw.amountCents, 1, MAX_CENTS) || typeof raw.note !== 'string') return null
  const createdAt = isInt(raw.createdAt, 0, 10_000_000_000_000) ? raw.createdAt : Date.now()
  return {
    id: raw.id,
    date: raw.date,
    fromWallet: raw.fromWallet,
    toWallet: raw.toWallet,
    fromCajaId: raw.fromCajaId,
    toCajaId: raw.toCajaId,
    amountCents: raw.amountCents,
    note: raw.note.trim().slice(0, 500),
    createdAt,
  }
}

function asCuadre(raw: unknown): Cuadre | null {
  if (!isRecord(raw) || !isId(raw.id) || !isId(raw.cajaId) || typeof raw.date !== 'string' || !isISODate(raw.date)) return null
  if (!isInt(raw.expectedCents, -MAX_CENTS, MAX_CENTS) || !isInt(raw.countedCents, 0, MAX_CENTS)) return null
  if (!isInt(raw.differenceCents, -MAX_CENTS, MAX_CENTS) || typeof raw.note !== 'string') return null
  const createdAt = isInt(raw.createdAt, 0, 10_000_000_000_000) ? raw.createdAt : Date.now()
  return {
    id: raw.id,
    cajaId: raw.cajaId,
    date: raw.date,
    expectedCents: raw.expectedCents,
    countedCents: raw.countedCents,
    differenceCents: raw.differenceCents,
    note: raw.note.trim().slice(0, 500),
    movementId: isId(raw.movementId) ? raw.movementId : null,
    createdAt,
  }
}

function asSale(raw: unknown): Sale | null {
  if (!isRecord(raw) || !isId(raw.id) || !isId(raw.cajaId) || !isId(raw.movementId)) return null
  if (typeof raw.date !== 'string' || !isISODate(raw.date) || typeof raw.product !== 'string') return null
  if (raw.wallet !== 'negocio' && raw.wallet !== 'personal') return null
  if (typeof raw.category !== 'string' || !PRODUCT_CATEGORIES.includes(raw.category as ProductCategory)) return null
  if (!isInt(raw.pieces, 1, 100_000) || !isInt(raw.unitPriceCents, 1, MAX_CENTS)) return null
  if (!isInt(raw.totalCents, 1, MAX_CENTS) || !isInt(raw.costCents, 0, MAX_CENTS)) return null
  const product = cleanLabel(raw.product, 120)
  if (!product || typeof raw.customer !== 'string') return null
  return {
    id: raw.id,
    date: raw.date,
    wallet: raw.wallet,
    cajaId: raw.cajaId,
    product,
    category: raw.category as ProductCategory,
    pieces: raw.pieces,
    unitPriceCents: raw.unitPriceCents,
    totalCents: raw.totalCents,
    costCents: raw.costCents,
    vendorId: isId(raw.vendorId) ? raw.vendorId : null,
    customer: cleanLabel(raw.customer, 80),
    movementId: raw.movementId,
    createdAt: isInt(raw.createdAt, 0, 10_000_000_000_000) ? raw.createdAt : Date.now(),
  }
}

function asAllocation(raw: unknown): SaleAllocation | null {
  if (!isRecord(raw) || !isId(raw.id) || !isId(raw.saleId)) return null
  if (!isInt(raw.pieces, 1, 100_000) || !isInt(raw.unitCostCents, 0, MAX_CENTS)) return null
  return {
    id: raw.id,
    saleId: raw.saleId,
    purchaseId: isId(raw.purchaseId) ? raw.purchaseId : null,
    pieces: raw.pieces,
    unitCostCents: raw.unitCostCents,
  }
}

function asDebt(raw: unknown): Debt | null {
  if (!isRecord(raw) || !isId(raw.id) || typeof raw.name !== 'string' || typeof raw.concept !== 'string') return null
  if (raw.direction !== 'me-deben' && raw.direction !== 'debo') return null
  if (raw.wallet !== 'negocio' && raw.wallet !== 'personal') return null
  if (typeof raw.dueDate !== 'string' || !isISODate(raw.dueDate) || typeof raw.note !== 'string') return null
  if (!isInt(raw.totalCents, 1, MAX_CENTS) || !isInt(raw.anticipoCents, 0, MAX_CENTS)) return null
  const name = cleanLabel(raw.name, 80)
  if (!name) return null
  return {
    id: raw.id,
    direction: raw.direction,
    wallet: raw.wallet,
    name,
    concept: cleanLabel(raw.concept, 120),
    totalCents: raw.totalCents,
    anticipoCents: raw.anticipoCents,
    dueDate: raw.dueDate,
    note: raw.note.trim().slice(0, 500),
    createdAt: isInt(raw.createdAt, 0, 10_000_000_000_000) ? raw.createdAt : Date.now(),
  }
}

function asDebtPayment(raw: unknown): DebtPayment | null {
  if (!isRecord(raw) || !isId(raw.id) || !isId(raw.debtId) || !isId(raw.cajaId) || !isId(raw.movementId)) return null
  if (typeof raw.date !== 'string' || !isISODate(raw.date) || typeof raw.note !== 'string') return null
  if (!isInt(raw.amountCents, 1, MAX_CENTS)) return null
  return {
    id: raw.id,
    debtId: raw.debtId,
    date: raw.date,
    amountCents: raw.amountCents,
    cajaId: raw.cajaId,
    movementId: raw.movementId,
    note: raw.note.trim().slice(0, 500),
    createdAt: isInt(raw.createdAt, 0, 10_000_000_000_000) ? raw.createdAt : Date.now(),
  }
}

function asVendor(raw: unknown): Vendor | null {
  if (!isRecord(raw) || !isId(raw.id) || typeof raw.name !== 'string' || typeof raw.active !== 'boolean') return null
  if (!isInt(raw.basePayCents, 0, MAX_CENTS)) return null
  const name = cleanLabel(raw.name, 40)
  if (!name) return null
  return {
    id: raw.id,
    name,
    basePayCents: raw.basePayCents,
    period: raw.period === 'semanal' ? 'semanal' : 'quincenal',
    active: raw.active,
    createdAt: isInt(raw.createdAt, 0, 10_000_000_000_000) ? raw.createdAt : Date.now(),
  }
}

function asRule(raw: unknown): CommissionRule | null {
  if (!isRecord(raw) || !isId(raw.id)) return null
  if (raw.mode !== 'fijo' && raw.mode !== 'porcentaje') return null
  if (!isInt(raw.amountCents, 0, MAX_CENTS) || !isInt(raw.percentBps, 0, 10_000)) return null
  const category = raw.category === 'todos' || PRODUCT_CATEGORIES.includes(raw.category as ProductCategory) ? raw.category : null
  if (category !== 'todos' && (typeof category !== 'string' || !PRODUCT_CATEGORIES.includes(category as ProductCategory))) return null
  return {
    id: raw.id,
    vendorId: raw.vendorId == null ? null : isId(raw.vendorId) ? raw.vendorId : null,
    category: category as CommissionRule['category'],
    mode: raw.mode,
    amountCents: raw.amountCents,
    percentBps: raw.percentBps,
  }
}

function asPayroll(raw: unknown): Payroll | null {
  if (!isRecord(raw) || !isId(raw.id) || !isId(raw.vendorId) || !isId(raw.cajaId) || !isId(raw.movementId)) return null
  if (typeof raw.date !== 'string' || !isISODate(raw.date)) return null
  if (typeof raw.periodStart !== 'string' || !isISODate(raw.periodStart)) return null
  if (typeof raw.periodEnd !== 'string' || !isISODate(raw.periodEnd)) return null
  if (!isInt(raw.baseCents, 0, MAX_CENTS) || !isInt(raw.commissionCents, 0, MAX_CENTS) || !isInt(raw.totalCents, 0, MAX_CENTS)) return null
  return {
    id: raw.id,
    vendorId: raw.vendorId,
    date: raw.date,
    periodStart: raw.periodStart,
    periodEnd: raw.periodEnd,
    baseCents: raw.baseCents,
    commissionCents: raw.commissionCents,
    totalCents: raw.totalCents,
    cajaId: raw.cajaId,
    movementId: raw.movementId,
    createdAt: isInt(raw.createdAt, 0, 10_000_000_000_000) ? raw.createdAt : Date.now(),
  }
}

function asTemplate(raw: unknown): RecurringTemplate | null {
  if (!isRecord(raw) || !isId(raw.id) || !isId(raw.cajaId) || !isId(raw.categoryId)) return null
  if (raw.wallet !== 'negocio' && raw.wallet !== 'personal') return null
  if (raw.cadence !== 'mensual' && raw.cadence !== 'semanal') return null
  if (typeof raw.concept !== 'string' || typeof raw.active !== 'boolean') return null
  if (!isInt(raw.amountCents, 1, MAX_CENTS)) return null
  const concept = cleanLabel(raw.concept, 120)
  if (!concept) return null
  return {
    id: raw.id,
    wallet: raw.wallet,
    cajaId: raw.cajaId,
    categoryId: raw.categoryId,
    concept,
    amountCents: raw.amountCents,
    cadence: raw.cadence,
    dayOfMonth: isInt(raw.dayOfMonth, 1, 31) ? raw.dayOfMonth : null,
    weekday: isInt(raw.weekday, 0, 6) ? raw.weekday : null,
    active: raw.active,
  }
}

function asPending(raw: unknown): RecurringPending | null {
  if (!isRecord(raw) || !isId(raw.id) || !isId(raw.templateId)) return null
  if (typeof raw.date !== 'string' || !isISODate(raw.date)) return null
  if (raw.status !== 'pendiente' && raw.status !== 'confirmado' && raw.status !== 'omitido') return null
  return {
    id: raw.id,
    templateId: raw.templateId,
    date: raw.date,
    status: raw.status,
    movementId: isId(raw.movementId) ? raw.movementId : null,
  }
}

function collect<T>(raw: unknown, map: (value: unknown) => T | null): { rows: T[]; skipped: number } {
  if (!Array.isArray(raw)) return { rows: [], skipped: 0 }
  const rows: T[] = []
  let skipped = 0
  for (const item of raw) {
    const next = map(item)
    if (next) rows.push(next)
    else skipped += 1
  }
  return { rows, skipped }
}

function asPreferences(raw: unknown): BackupPreferences {
  const fallback: BackupPreferences = {
    hideAmounts: true,
    theme: 'system',
    lastType: 'gasto',
    lastCategoryByType: {},
    lastMethod: 'efectivo',
    activeWallet: 'negocio',
    salesGoalCents: null,
    payPeriod: 'quincenal',
    syncEnabled: false,
  }
  if (!isRecord(raw)) return fallback
  const theme: ThemePreference = raw.theme === 'light' || raw.theme === 'dark' || raw.theme === 'system' ? raw.theme : 'system'
  const lastType: MovementType = raw.lastType === 'ingreso' || raw.lastType === 'gasto' ? raw.lastType : 'gasto'
  const lastMethod: PaymentMethod =
    raw.lastMethod === 'efectivo' || raw.lastMethod === 'transferencia' || raw.lastMethod === 'tarjeta'
      ? raw.lastMethod
      : 'efectivo'
  const lastCategoryByType: BackupPreferences['lastCategoryByType'] = {}
  if (isRecord(raw.lastCategoryByType)) {
    if (isId(raw.lastCategoryByType.ingreso)) lastCategoryByType.ingreso = raw.lastCategoryByType.ingreso
    if (isId(raw.lastCategoryByType.gasto)) lastCategoryByType.gasto = raw.lastCategoryByType.gasto
  }
  return {
    hideAmounts: typeof raw.hideAmounts === 'boolean' ? raw.hideAmounts : true,
    theme,
    lastType,
    lastCategoryByType,
    lastMethod,
    activeWallet: raw.activeWallet === 'personal' ? 'personal' : 'negocio',
    salesGoalCents: isInt(raw.salesGoalCents, 0, MAX_CENTS) ? raw.salesGoalCents : null,
    payPeriod: raw.payPeriod === 'semanal' ? 'semanal' : 'quincenal',
    syncEnabled: raw.syncEnabled === true,
  }
}

export function buildBackup(data: AppData, now = new Date()): BackupV1 {
  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    categories: data.categories,
    movements: data.movements,
    envelopes: data.envelopes,
    assignments: data.assignments,
    purchases: data.purchases,
    cajas: data.cajas,
    transfers: data.transfers,
    cuadres: data.cuadres,
    sales: data.sales,
    allocations: data.allocations,
    debts: data.debts,
    debtPayments: data.debtPayments,
    vendors: data.vendors,
    commissionRules: data.commissionRules,
    payrolls: data.payrolls,
    recurringTemplates: data.recurringTemplates,
    recurringPendings: data.recurringPendings,
    preferences: {
      hideAmounts: data.settings.hideAmounts,
      theme: data.settings.theme,
      lastType: data.settings.lastType,
      lastCategoryByType: data.settings.lastCategoryByType,
      lastMethod: data.settings.lastMethod,
      activeWallet: data.settings.activeWallet,
      salesGoalCents: data.settings.salesGoalCents,
      payPeriod: data.settings.payPeriod,
      syncEnabled: data.settings.syncEnabled,
    },
  }
}

export function parseBackup(text: string): { backup: BackupV1; skipped: number } {
  if (text.length > 8_000_000) throw new BackupError('Ese archivo está muy grande.')
  let raw: unknown
  try {
    raw = JSON.parse(text) as unknown
  } catch {
    throw new BackupError('Ese archivo no es un JSON válido.')
  }
  if (!isRecord(raw) || raw.app !== BACKUP_APP || (raw.version !== 1 && raw.version !== 2)) {
    throw new BackupError('Ese archivo no es un respaldo de Mobstar Finanzas.')
  }
  const required = ['categories', 'movements', 'envelopes', 'assignments', 'purchases'] as const
  for (const key of required) {
    if (!Array.isArray(raw[key])) throw new BackupError('Al respaldo le faltan datos.')
  }
  const categories = collect(raw.categories, asCategory)
  const movements = collect(raw.movements, asMovement)
  const envelopes = collect(raw.envelopes, asEnvelope)
  const assignments = collect(raw.assignments, asAssignment)
  const purchases = collect(raw.purchases, asPurchase)
  const cajas = collect(raw.cajas, asCaja)
  const transfers = collect(raw.transfers, asTransfer)
  const cuadres = collect(raw.cuadres, asCuadre)
  const sales = collect(raw.sales, asSale)
  const allocations = collect(raw.allocations, asAllocation)
  const debts = collect(raw.debts, asDebt)
  const debtPayments = collect(raw.debtPayments, asDebtPayment)
  const vendors = collect(raw.vendors, asVendor)
  const commissionRules = collect(raw.commissionRules, asRule)
  const payrolls = collect(raw.payrolls, asPayroll)
  const recurringTemplates = collect(raw.recurringTemplates, asTemplate)
  const recurringPendings = collect(raw.recurringPendings, asPending)
  const skipped =
    categories.skipped +
    movements.skipped +
    envelopes.skipped +
    assignments.skipped +
    purchases.skipped +
    cajas.skipped +
    transfers.skipped +
    cuadres.skipped +
    sales.skipped +
    allocations.skipped +
    debts.skipped +
    debtPayments.skipped +
    vendors.skipped +
    commissionRules.skipped +
    payrolls.skipped +
    recurringTemplates.skipped +
    recurringPendings.skipped
  return {
    skipped,
    backup: {
      app: BACKUP_APP,
      version: 2,
      exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : new Date().toISOString(),
      categories: dedupe(categories.rows),
      movements: dedupe(movements.rows),
      envelopes: dedupe(envelopes.rows),
      assignments: dedupe(assignments.rows),
      purchases: dedupe(purchases.rows),
      cajas: dedupe(cajas.rows),
      transfers: dedupe(transfers.rows),
      cuadres: dedupe(cuadres.rows),
      sales: dedupe(sales.rows),
      allocations: dedupe(allocations.rows),
      debts: dedupe(debts.rows),
      debtPayments: dedupe(debtPayments.rows),
      vendors: dedupe(vendors.rows),
      commissionRules: dedupe(commissionRules.rows),
      payrolls: dedupe(payrolls.rows),
      recurringTemplates: dedupe(recurringTemplates.rows),
      recurringPendings: dedupe(recurringPendings.rows),
      preferences: asPreferences(raw.preferences),
    },
  }
}

function csvCell(value: string | number): string {
  const source = String(value)
  const safe = /^[=+\-@\t\r]/.test(source) ? `'${source}` : source
  if (/[",\n\r]/.test(safe)) return `"${safe.replace(/"/g, '""')}"`
  return safe
}

function csvRow(cells: (string | number)[]): string {
  return cells.map(csvCell).join(',')
}

function moneyDecimal(cents: number): string {
  return (cents / 100).toFixed(2)
}

export function movementsToCsv(movements: Movement[], categories: Category[]): string {
  const names = new Map(categories.map((category) => [category.id, category.name]))
  const lines = [csvRow(['fecha', 'tipo', 'categoria', 'concepto', 'monto', 'metodo', 'nota'])]
  const sorted = [...movements].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
  for (const movement of sorted) {
    lines.push(
      csvRow([
        movement.date,
        movement.type,
        names.get(movement.categoryId) ?? '',
        movement.concept,
        moneyDecimal(movement.amountCents),
        movement.method,
        movement.note,
      ]),
    )
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`
}

export function purchasesToCsv(purchases: Purchase[]): string {
  const lines = [
    csvRow([
      'fecha',
      'producto',
      'categoria',
      'piezas',
      'costo_unitario',
      'costo_total',
      'proveedor',
      'precio_venta',
      'margen',
    ]),
  ]
  const sorted = [...purchases].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
  for (const purchase of sorted) {
    const ratio = marginRatio(purchase.unitCostCents, purchase.targetPriceCents)
    lines.push(
      csvRow([
        purchase.date,
        purchase.product,
        PRODUCT_LABEL[purchase.category],
        purchase.pieces,
        moneyDecimal(purchase.unitCostCents),
        moneyDecimal(purchase.pieces * purchase.unitCostCents),
        purchase.supplier,
        moneyDecimal(purchase.targetPriceCents),
        ratio == null ? '' : (ratio * 100).toFixed(1),
      ]),
    )
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`
}

export function envelopesToCsv(
  envelopes: Envelope[],
  assignments: EnvelopeAssignment[],
): string {
  const lines = [csvRow(['nombre', 'meta_mensual', 'mes', 'apartado'])]
  const sorted = [...envelopes].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'es'))
  for (const envelope of sorted) {
    const rows = assignments.filter((assignment) => assignment.envelopeId === envelope.id)
    if (rows.length === 0) {
      lines.push(csvRow([envelope.name, moneyDecimal(envelope.monthlyTargetCents), '', '0.00']))
      continue
    }
    for (const assignment of [...rows].sort((a, b) => a.month.localeCompare(b.month))) {
      lines.push(
        csvRow([
          envelope.name,
          moneyDecimal(envelope.monthlyTargetCents),
          assignment.month,
          moneyDecimal(assignment.amountCents),
        ]),
      )
    }
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`
}

export function backupHasPin(text: string): boolean {
  return /pinHash|pinSalt/i.test(text)
}
