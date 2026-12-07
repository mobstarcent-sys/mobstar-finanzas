export type MovementType = 'ingreso' | 'gasto'

export type PaymentMethod = 'efectivo' | 'transferencia' | 'tarjeta'

export type WalletId = 'negocio' | 'personal'

export type MovementKind = 'operacion' | 'ajuste' | 'nomina'

export type Flow = 'in' | 'out'

export type PayPeriod = 'semanal' | 'quincenal'

export type DebtDirection = 'me-deben' | 'debo'

export type CommissionMode = 'fijo' | 'porcentaje'

export type CajaKind = 'efectivo' | 'banco' | 'tarjeta' | 'otro'

export type ProductCategory =
  | 'iphones'
  | 'accesorios'
  | 'carteras'
  | 'perfumes'
  | 'cremas'
  | 'ropa'

export type ThemePreference = 'light' | 'dark' | 'system'

export interface Category {
  id: string
  name: string
  type: MovementType
  archived: boolean
  sortOrder: number
}

export interface Movement {
  id: string
  date: string
  type: MovementType
  kind: MovementKind
  flow: Flow
  wallet: WalletId
  cajaId: string
  categoryId: string
  concept: string
  amountCents: number
  method: PaymentMethod
  note: string
  saleId: string | null
  createdAt: number
  updatedAt: number
}

export interface Envelope {
  id: string
  wallet: WalletId
  name: string
  monthlyTargetCents: number
  sortOrder: number
  createdAt: number
}

export interface EnvelopeAssignment {
  id: string
  envelopeId: string
  month: string
  amountCents: number
  updatedAt: number
}

export interface Purchase {
  id: string
  wallet: WalletId
  date: string
  product: string
  category: ProductCategory
  pieces: number
  unitCostCents: number
  supplier: string
  targetPriceCents: number
  createdAt: number
  updatedAt: number
}

export interface Caja {
  id: string
  wallet: WalletId
  name: string
  kind: CajaKind
  openingCents: number
  archived: boolean
  sortOrder: number
}

export interface Transfer {
  id: string
  date: string
  fromWallet: WalletId
  toWallet: WalletId
  fromCajaId: string
  toCajaId: string
  amountCents: number
  note: string
  createdAt: number
}

export interface Cuadre {
  id: string
  cajaId: string
  date: string
  expectedCents: number
  countedCents: number
  differenceCents: number
  note: string
  movementId: string | null
  createdAt: number
}

export interface Sale {
  id: string
  date: string
  wallet: WalletId
  cajaId: string
  product: string
  category: ProductCategory
  pieces: number
  unitPriceCents: number
  totalCents: number
  costCents: number
  vendorId: string | null
  customer: string
  movementId: string
  createdAt: number
}

export interface SaleAllocation {
  id: string
  saleId: string
  purchaseId: string | null
  pieces: number
  unitCostCents: number
}

export interface Debt {
  id: string
  direction: DebtDirection
  wallet: WalletId
  name: string
  concept: string
  totalCents: number
  anticipoCents: number
  dueDate: string
  note: string
  createdAt: number
}

export interface DebtPayment {
  id: string
  debtId: string
  date: string
  amountCents: number
  cajaId: string
  movementId: string
  note: string
  createdAt: number
}

export interface Vendor {
  id: string
  name: string
  basePayCents: number
  period: PayPeriod
  active: boolean
  createdAt: number
}

export interface CommissionRule {
  id: string
  vendorId: string | null
  category: ProductCategory | 'todos'
  mode: CommissionMode
  amountCents: number
  percentBps: number
}

export interface Payroll {
  id: string
  vendorId: string
  date: string
  periodStart: string
  periodEnd: string
  baseCents: number
  commissionCents: number
  totalCents: number
  cajaId: string
  movementId: string
  createdAt: number
}

export interface RecurringTemplate {
  id: string
  wallet: WalletId
  cajaId: string
  categoryId: string
  concept: string
  amountCents: number
  cadence: 'mensual' | 'semanal'
  dayOfMonth: number | null
  weekday: number | null
  active: boolean
}

export interface RecurringPending {
  id: string
  templateId: string
  date: string
  status: 'pendiente' | 'confirmado' | 'omitido'
  movementId: string | null
}

export interface Settings {
  id: 'settings'
  pinHash: string | null
  pinSalt: string | null
  pinIterations: number
  pinLength: number | null
  hideAmounts: boolean
  theme: ThemePreference
  lastType: MovementType
  lastCategoryByType: Partial<Record<MovementType, string>>
  lastMethod: PaymentMethod
  failedPinAttempts: number
  pinLockedUntil: number | null
  activeWallet: WalletId
  salesGoalCents: number | null
  payPeriod: PayPeriod
  syncEnabled: boolean
}

export interface AppData {
  settings: Settings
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
}

/** Margin floor by product line. Other lines have no fixed target. */
export const MARGIN_TARGETS: Partial<Record<ProductCategory, number>> = {
  iphones: 0.2,
  accesorios: 0.5,
}

export const PRODUCT_CATEGORIES: ProductCategory[] = [
  'iphones',
  'accesorios',
  'carteras',
  'perfumes',
  'cremas',
  'ropa',
]
