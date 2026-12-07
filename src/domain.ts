import { foldText, addDaysISO, daysInMonth, todayISO } from './money'
import { defaultCajaId, defaultCajas, defaultSettings } from './defaults'
import type {
  AppData,
  Caja,
  CommissionRule,
  Debt,
  DebtPayment,
  Envelope,
  Movement,
  PayPeriod,
  Payroll,
  ProductCategory,
  Purchase,
  RecurringPending,
  RecurringTemplate,
  Sale,
  SaleAllocation,
  Settings,
  Transfer,
  WalletId,
} from './types'
import { marginStatus, marginRatio } from './calc'

export interface SaleInput {
  date: string
  wallet: WalletId
  cajaId: string
  product: string
  category: ProductCategory
  pieces: number
  unitPriceCents: number
  vendorId: string | null
  customer: string
  preferredPurchaseId?: string | null
}

export interface StockRow {
  product: string
  category: ProductCategory
  pieces: number
  costCents: number
  daysQuiet: number
  lowMargin: boolean
}

export interface AppAlert {
  id: string
  tone: 'bad' | 'warn'
  title: string
  detail: string
}

export function completeSettings(raw: Partial<Settings> | undefined): Settings {
  const next = defaultSettings()
  if (!raw) return next
  for (const [key, value] of Object.entries(raw)) {
    if (value !== undefined) (next as unknown as Record<string, unknown>)[key] = value
  }
  next.id = 'settings'
  return next
}

export function normalizeData(raw: Partial<AppData> | null | undefined): { data: AppData; changed: boolean } {
  const settings = completeSettings(raw?.settings)
  const cajas = mergeCajas(raw?.cajas ?? [])
  const movements = (raw?.movements ?? []).map((movement) => completeMovement(movement))
  const envelopes = (raw?.envelopes ?? []).map((envelope) => ({
    ...envelope,
    wallet: envelope.wallet === 'personal' || envelope.wallet === 'negocio' ? envelope.wallet : 'negocio',
  }))
  const purchases = (raw?.purchases ?? []).map((purchase) => ({
    ...purchase,
    wallet: purchase.wallet === 'personal' || purchase.wallet === 'negocio' ? purchase.wallet : 'negocio',
  }))
  const data: AppData = {
    settings,
    categories: raw?.categories ?? [],
    movements,
    envelopes,
    assignments: raw?.assignments ?? [],
    purchases,
    cajas,
    transfers: raw?.transfers ?? [],
    cuadres: raw?.cuadres ?? [],
    sales: raw?.sales ?? [],
    allocations: raw?.allocations ?? [],
    debts: raw?.debts ?? [],
    debtPayments: raw?.debtPayments ?? [],
    vendors: raw?.vendors ?? [],
    commissionRules: raw?.commissionRules ?? [],
    payrolls: raw?.payrolls ?? [],
    recurringTemplates: raw?.recurringTemplates ?? [],
    recurringPendings: raw?.recurringPendings ?? [],
  }
  const changed =
    raw?.settings?.activeWallet == null ||
    (raw.cajas?.length ?? 0) < defaultCajas().length ||
    (raw.movements ?? []).some((movement) => !movement.wallet || !movement.cajaId || !movement.kind) ||
    (raw.envelopes ?? []).some((envelope) => !envelope.wallet) ||
    (raw.purchases ?? []).some((purchase) => !purchase.wallet)
  return { data, changed }
}

function mergeCajas(existing: Caja[]): Caja[] {
  const byId = new Map(existing.map((caja) => [caja.id, caja]))
  for (const caja of defaultCajas()) {
    if (!byId.has(caja.id)) byId.set(caja.id, caja)
  }
  return [...byId.values()].sort((a, b) => a.sortOrder - b.sortOrder)
}

function completeMovement(movement: Movement): Movement {
  const wallet = movement.wallet === 'personal' || movement.wallet === 'negocio' ? movement.wallet : 'negocio'
  const kind = movement.kind === 'ajuste' || movement.kind === 'nomina' || movement.kind === 'operacion' ? movement.kind : 'operacion'
  const flow = movement.flow === 'in' || movement.flow === 'out' ? movement.flow : movement.type === 'ingreso' ? 'in' : 'out'
  return {
    ...movement,
    wallet,
    kind,
    flow,
    cajaId: movement.cajaId || defaultCajaId(wallet, movement.method),
    saleId: movement.saleId ?? null,
  }
}

export function cajaBalance(
  caja: Caja,
  movements: Movement[],
  transfers: Transfer[],
): number {
  let total = caja.openingCents
  for (const movement of movements) {
    if (movement.cajaId !== caja.id) continue
    total += movement.flow === 'in' ? movement.amountCents : -movement.amountCents
  }
  for (const transfer of transfers) {
    if (transfer.fromCajaId === caja.id) total -= transfer.amountCents
    if (transfer.toCajaId === caja.id) total += transfer.amountCents
  }
  return total
}

export function remainingPieces(purchase: Purchase, allocations: SaleAllocation[]): number {
  const used = allocations
    .filter((row) => row.purchaseId === purchase.id)
    .reduce((sum, row) => sum + row.pieces, 0)
  return Math.max(0, purchase.pieces - used)
}

export function allocateFifo(
  purchases: Purchase[],
  allocations: SaleAllocation[],
  product: string,
  pieces: number,
  preferredPurchaseId?: string | null,
): { lines: { purchaseId: string | null; pieces: number; unitCostCents: number }[]; uncovered: number } {
  const name = foldText(product)
  const lots = purchases
    .filter((purchase) => foldText(purchase.product) === name && remainingPieces(purchase, allocations) > 0)
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
  if (preferredPurchaseId) {
    lots.sort((a, b) => (a.id === preferredPurchaseId ? -1 : b.id === preferredPurchaseId ? 1 : 0))
  }
  const lines: { purchaseId: string | null; pieces: number; unitCostCents: number }[] = []
  let left = pieces
  for (const lot of lots) {
    const available = remainingPieces(lot, allocations)
    const take = Math.min(available, left)
    if (take <= 0) continue
    lines.push({ purchaseId: lot.id, pieces: take, unitCostCents: lot.unitCostCents })
    left -= take
    if (left === 0) break
  }
  return { lines, uncovered: left }
}

export function stockRows(data: Pick<AppData, 'purchases' | 'allocations' | 'sales'>, today: string): StockRow[] {
  const names = new Map<string, { product: string; category: ProductCategory }>()
  for (const purchase of data.purchases) {
    const key = foldText(purchase.product)
    if (!names.has(key)) names.set(key, { product: purchase.product, category: purchase.category })
  }
  const rows: StockRow[] = []
  for (const [key, info] of names) {
    const lots = data.purchases.filter((purchase) => foldText(purchase.product) === key)
    const pieces = lots.reduce((sum, lot) => sum + remainingPieces(lot, data.allocations), 0)
    if (pieces <= 0) continue
    const costCents = lots.reduce((sum, lot) => sum + remainingPieces(lot, data.allocations) * lot.unitCostCents, 0)
    const sales = data.sales.filter((sale) => foldText(sale.product) === key).map((sale) => sale.date)
    const newestPurchase = lots.map((lot) => lot.date).sort().at(-1) ?? today
    const lastMove = sales.sort().at(-1) ?? newestPurchase
    const daysQuiet = daysBetween(lastMove, today)
    const lowMargin = lots.some((lot) => {
      if (remainingPieces(lot, data.allocations) <= 0 || lot.targetPriceCents <= 0) return false
      const status = marginStatus(lot.category, marginRatio(lot.unitCostCents, lot.targetPriceCents))
      return status === 'low' || status === 'below-cost'
    })
    rows.push({ product: info.product, category: info.category, pieces, costCents, daysQuiet, lowMargin })
  }
  return rows.sort((a, b) => b.daysQuiet - a.daysQuiet || a.product.localeCompare(b.product, 'es'))
}

export function daysBetween(from: string, to: string): number {
  const [fy, fm, fd] = from.split('-').map(Number)
  const [ty, tm, td] = to.split('-').map(Number)
  const start = Date.UTC(fy, fm - 1, fd)
  const end = Date.UTC(ty, tm - 1, td)
  return Math.max(0, Math.round((end - start) / 86_400_000))
}

export function debtBalance(debt: Debt, payments: DebtPayment[]): number {
  const paid = payments.filter((payment) => payment.debtId === debt.id).reduce((sum, payment) => sum + payment.amountCents, 0)
  return Math.max(0, debt.totalCents - debt.anticipoCents - paid)
}

export function isOverdue(debt: Debt, payments: DebtPayment[], today: string): boolean {
  return debt.dueDate < today && debtBalance(debt, payments) > 0
}

export function commissionFor(
  rules: CommissionRule[],
  vendorId: string,
  category: ProductCategory,
  pieces: number,
  totalCents: number,
): number {
  const rule =
    rules.find((item) => item.vendorId === vendorId && item.category === category) ??
    rules.find((item) => item.vendorId === vendorId && item.category === 'todos') ??
    rules.find((item) => item.vendorId == null && item.category === category) ??
    rules.find((item) => item.vendorId == null && item.category === 'todos')
  if (!rule) return 0
  if (rule.mode === 'fijo') return rule.amountCents * pieces
  return Math.round((totalCents * rule.percentBps) / 10_000)
}

export function commissionDue(
  sales: Sale[],
  rules: CommissionRule[],
  vendorId: string,
  start: string,
  end: string,
): number {
  return sales
    .filter((sale) => sale.vendorId === vendorId && sale.date >= start && sale.date <= end)
    .reduce((sum, sale) => sum + commissionFor(rules, vendorId, sale.category, sale.pieces, sale.totalCents), 0)
}

export function periodContaining(iso: string, period: PayPeriod): { start: string; end: string } {
  const [year, month, day] = iso.split('-').map(Number)
  if (period === 'quincenal') {
    if (day <= 15) return { start: `${iso.slice(0, 7)}-01`, end: `${iso.slice(0, 7)}-15` }
    const last = String(daysInMonth(year, month - 1)).padStart(2, '0')
    return { start: `${iso.slice(0, 7)}-16`, end: `${iso.slice(0, 7)}-${last}` }
  }
  const date = new Date(year, month - 1, day)
  const weekday = date.getDay()
  const delta = weekday === 0 ? 6 : weekday - 1
  const start = new Date(year, month - 1, day - delta)
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6)
  return { start: todayISO(start), end: todayISO(end) }
}

export function weightedMargin(sales: Sale[]): number | null {
  const revenue = sales.reduce((sum, sale) => sum + sale.totalCents, 0)
  if (revenue <= 0) return null
  const profit = sales.reduce((sum, sale) => sum + (sale.totalCents - sale.costCents), 0)
  return profit / revenue
}

export function breakEvenRevenue(fixedCents: number, margin: number | null): number | null {
  if (margin == null || margin <= 0.01) return null
  return Math.round(fixedCents / margin)
}

export function occurrenceOn(template: RecurringTemplate, iso: string): boolean {
  if (!template.active) return false
  const [year, month, day] = iso.split('-').map(Number)
  if (template.cadence === 'mensual') {
    const last = daysInMonth(year, month - 1)
    const target = Math.min(template.dayOfMonth ?? 1, last)
    return day === target
  }
  return new Date(year, month - 1, day).getDay() === (template.weekday ?? 1)
}

export function latestOccurrence(template: RecurringTemplate, today: string): string | null {
  for (let i = 0; i < 40; i += 1) {
    const iso = addDaysISO(today, -i)
    if (occurrenceOn(template, iso)) return iso
  }
  return null
}

export function syncPendings(data: AppData, today: string): AppData {
  const extra: RecurringPending[] = []
  for (const template of data.recurringTemplates) {
    const date = latestOccurrence(template, today)
    if (!date) continue
    const id = `${template.id}:${date}`
    if (data.recurringPendings.some((row) => row.id === id)) continue
    extra.push({ id, templateId: template.id, date, status: 'pendiente', movementId: null })
  }
  if (extra.length === 0) return data
  return { ...data, recurringPendings: [...data.recurringPendings, ...extra] }
}

export function incomeCategoryId(category: ProductCategory): string {
  if (category === 'iphones') return 'ingreso-iphone'
  if (category === 'accesorios') return 'ingreso-accesorios'
  return 'ingreso-otros'
}

export function recordSale(data: AppData, input: SaleInput, now = Date.now()): { ok: true; data: AppData } | { ok: false; error: string } {
  if (!input.product.trim()) return { ok: false, error: '¿Qué vendiste?' }
  if (!Number.isInteger(input.pieces) || input.pieces < 1) return { ok: false, error: 'Las piezas tienen que ser un entero.' }
  if (input.unitPriceCents <= 0) return { ok: false, error: 'Pon el precio de venta.' }
  const allocated = allocateFifo(data.purchases, data.allocations, input.product, input.pieces, input.preferredPurchaseId)
  const lines = [...allocated.lines]
  if (allocated.uncovered > 0) {
    lines.push({ purchaseId: null, pieces: allocated.uncovered, unitCostCents: 0 })
  }
  const costCents = lines.reduce((sum, line) => sum + line.pieces * line.unitCostCents, 0)
  const totalCents = input.pieces * input.unitPriceCents
  const saleId = crypto.randomUUID()
  const movementId = crypto.randomUUID()
  const caja = data.cajas.find((item) => item.id === input.cajaId)
  const movement: Movement = {
    id: movementId,
    date: input.date,
    type: 'ingreso',
    kind: 'operacion',
    flow: 'in',
    wallet: input.wallet,
    cajaId: input.cajaId,
    categoryId: incomeCategoryId(input.category),
    concept: input.product.trim(),
    amountCents: totalCents,
    method: methodForCaja(caja),
    note: input.customer ? `Cliente: ${input.customer}` : '',
    saleId,
    createdAt: now,
    updatedAt: now,
  }
  const sale: Sale = {
    id: saleId,
    date: input.date,
    wallet: input.wallet,
    cajaId: input.cajaId,
    product: input.product.trim(),
    category: input.category,
    pieces: input.pieces,
    unitPriceCents: input.unitPriceCents,
    totalCents,
    costCents,
    vendorId: input.vendorId,
    customer: input.customer.trim(),
    movementId,
    createdAt: now,
  }
  const allocations = lines.map((line) => ({
    id: crypto.randomUUID(),
    saleId,
    purchaseId: line.purchaseId,
    pieces: line.pieces,
    unitCostCents: line.unitCostCents,
  }))
  return {
    ok: true,
    data: {
      ...data,
      movements: [movement, ...data.movements],
      sales: [sale, ...data.sales],
      allocations: [...data.allocations, ...allocations],
    },
  }
}

export function recordCuadre(
  data: AppData,
  input: { cajaId: string; date: string; countedCents: number; note: string },
  now = Date.now(),
): { ok: true; data: AppData } | { ok: false; error: string } {
  const caja = data.cajas.find((item) => item.id === input.cajaId)
  if (!caja) return { ok: false, error: 'Elige una caja.' }
  const expected = cajaBalance(caja, data.movements, data.transfers)
  const difference = input.countedCents - expected
  let movementId: string | null = null
  let movements = data.movements
  if (difference !== 0) {
    movementId = crypto.randomUUID()
    const flow = difference > 0 ? 'in' : 'out'
    movements = [
      {
        id: movementId,
        date: input.date,
        type: flow === 'in' ? 'ingreso' : 'gasto',
        kind: 'ajuste',
        flow,
        wallet: caja.wallet,
        cajaId: caja.id,
        categoryId: flow === 'in' ? 'ingreso-otros' : 'gasto-otros',
        concept: `Cuadre ${caja.name}`,
        amountCents: Math.abs(difference),
        method: methodForCaja(caja),
        note: input.note.trim(),
        saleId: null,
        createdAt: now,
        updatedAt: now,
      },
      ...movements,
    ]
  }
  return {
    ok: true,
    data: {
      ...data,
      movements,
      cuadres: [
        {
          id: crypto.randomUUID(),
          cajaId: caja.id,
          date: input.date,
          expectedCents: expected,
          countedCents: input.countedCents,
          differenceCents: difference,
          note: input.note.trim(),
          movementId,
          createdAt: now,
        },
        ...data.cuadres,
      ],
    },
  }
}

export function recordTransfer(
  data: AppData,
  input: { date: string; fromCajaId: string; toCajaId: string; amountCents: number; note: string },
  now = Date.now(),
): { ok: true; data: AppData } | { ok: false; error: string } {
  if (input.fromCajaId === input.toCajaId) return { ok: false, error: 'Elige dos cajas distintas.' }
  const from = data.cajas.find((caja) => caja.id === input.fromCajaId)
  const to = data.cajas.find((caja) => caja.id === input.toCajaId)
  if (!from || !to) return { ok: false, error: 'No encontré esas cajas.' }
  if (input.amountCents <= 0) return { ok: false, error: 'Pon el monto.' }
  const transfer: Transfer = {
    id: crypto.randomUUID(),
    date: input.date,
    fromWallet: from.wallet,
    toWallet: to.wallet,
    fromCajaId: from.id,
    toCajaId: to.id,
    amountCents: input.amountCents,
    note: input.note.trim(),
    createdAt: now,
  }
  return { ok: true, data: { ...data, transfers: [transfer, ...data.transfers] } }
}

export function recordDebtPayment(
  data: AppData,
  input: { debtId: string; date: string; amountCents: number; cajaId: string; note: string },
  now = Date.now(),
): { ok: true; data: AppData } | { ok: false; error: string } {
  const debt = data.debts.find((item) => item.id === input.debtId)
  const caja = data.cajas.find((item) => item.id === input.cajaId)
  if (!debt || !caja) return { ok: false, error: 'Revisa la deuda y la caja.' }
  const open = debtBalance(debt, data.debtPayments)
  if (input.amountCents <= 0 || input.amountCents > open) return { ok: false, error: 'Ese abono no cabe en el saldo.' }
  const movementId = crypto.randomUUID()
  const incoming = debt.direction === 'me-deben'
  const movement: Movement = {
    id: movementId,
    date: input.date,
    type: incoming ? 'ingreso' : 'gasto',
    kind: 'operacion',
    flow: incoming ? 'in' : 'out',
    wallet: debt.wallet,
    cajaId: caja.id,
    categoryId: incoming ? 'ingreso-otros' : 'gasto-otros',
    concept: incoming ? `Cobro de ${debt.name}` : `Pago a ${debt.name}`,
    amountCents: input.amountCents,
    method: methodForCaja(caja),
    note: input.note.trim(),
    saleId: null,
    createdAt: now,
    updatedAt: now,
  }
  const payment: DebtPayment = {
    id: crypto.randomUUID(),
    debtId: debt.id,
    date: input.date,
    amountCents: input.amountCents,
    cajaId: caja.id,
    movementId,
    note: input.note.trim(),
    createdAt: now,
  }
  return {
    ok: true,
    data: {
      ...data,
      movements: [movement, ...data.movements],
      debtPayments: [...data.debtPayments, payment],
    },
  }
}

export function recordPayroll(
  data: AppData,
  input: { vendorId: string; date: string; cajaId: string },
  now = Date.now(),
): { ok: true; data: AppData } | { ok: false; error: string } {
  const vendor = data.vendors.find((item) => item.id === input.vendorId && item.active)
  const caja = data.cajas.find((item) => item.id === input.cajaId)
  if (!vendor || !caja) return { ok: false, error: 'Elige vendedor y caja.' }
  const period = periodContaining(input.date, vendor.period)
  const overlap = data.payrolls.some(
    (row) => row.vendorId === vendor.id && row.periodStart === period.start && row.periodEnd === period.end,
  )
  if (overlap) return { ok: false, error: 'Ese periodo ya está pagado.' }
  const commissionCents = commissionDue(data.sales, data.commissionRules, vendor.id, period.start, period.end)
  const total = vendor.basePayCents + commissionCents
  const movementId = crypto.randomUUID()
  const payroll: Payroll = {
    id: crypto.randomUUID(),
    vendorId: vendor.id,
    date: input.date,
    periodStart: period.start,
    periodEnd: period.end,
    baseCents: vendor.basePayCents,
    commissionCents,
    totalCents: total,
    cajaId: caja.id,
    movementId,
    createdAt: now,
  }
  const movement: Movement = {
    id: movementId,
    date: input.date,
    type: 'gasto',
    kind: 'nomina',
    flow: 'out',
    wallet: caja.wallet,
    cajaId: caja.id,
    categoryId: 'gasto-sueldos',
    concept: `Nómina ${vendor.name}`,
    amountCents: total,
    method: methodForCaja(caja),
    note: `${period.start} a ${period.end}`,
    saleId: null,
    createdAt: now,
    updatedAt: now,
  }
  return { ok: true, data: { ...data, payrolls: [payroll, ...data.payrolls], movements: [movement, ...data.movements] } }
}

export function confirmPending(data: AppData, pendingId: string, now = Date.now()): { ok: true; data: AppData } | { ok: false; error: string } {
  const pending = data.recurringPendings.find((row) => row.id === pendingId)
  const template = pending ? data.recurringTemplates.find((row) => row.id === pending.templateId) : undefined
  if (!pending || !template || pending.status !== 'pendiente') return { ok: false, error: 'Ese gasto ya no está pendiente.' }
  const caja = data.cajas.find((item) => item.id === template.cajaId)
  const movementId = crypto.randomUUID()
  const movement: Movement = {
    id: movementId,
    date: pending.date,
    type: 'gasto',
    kind: 'operacion',
    flow: 'out',
    wallet: template.wallet,
    cajaId: template.cajaId,
    categoryId: template.categoryId,
    concept: template.concept,
    amountCents: template.amountCents,
    method: methodForCaja(caja),
    note: 'Gasto recurrente',
    saleId: null,
    createdAt: now,
    updatedAt: now,
  }
  return {
    ok: true,
    data: {
      ...data,
      movements: [movement, ...data.movements],
      recurringPendings: data.recurringPendings.map((row) =>
        row.id === pending.id ? { ...row, status: 'confirmado', movementId } : row,
      ),
    },
  }
}

export function envelopeBehind(
  envelope: Envelope,
  assignedCents: number,
  month: string,
  today: string,
): boolean {
  if (!today.startsWith(month) || envelope.monthlyTargetCents <= 0) return false
  const day = Number(today.slice(8))
  if (day < 3) return false
  const [year, monthNumber] = month.split('-').map(Number)
  const days = daysInMonth(year, monthNumber - 1)
  const expected = Math.round((envelope.monthlyTargetCents * day) / days)
  return assignedCents + 100 < expected
}

export function buildAlerts(data: AppData, today: string, wallet: WalletId): AppAlert[] {
  const alerts: AppAlert[] = []
  const month = today.slice(0, 7)
  for (const envelope of data.envelopes.filter((item) => item.wallet === wallet)) {
    const assigned = data.assignments.find((row) => row.envelopeId === envelope.id && row.month === month)?.amountCents ?? 0
    if (envelopeBehind(envelope, assigned, month, today)) {
      alerts.push({
        id: `apartado-${envelope.id}`,
        tone: 'warn',
        title: `${envelope.name} va atrasado`,
        detail: 'Llevas menos apartado de lo que toca a este día del mes.',
      })
    }
  }
  for (const debt of data.debts.filter((item) => item.wallet === wallet)) {
    if (!isOverdue(debt, data.debtPayments, today)) continue
    alerts.push({
      id: `deuda-${debt.id}`,
      tone: 'bad',
      title: debt.direction === 'me-deben' ? `${debt.name} ya se pasó` : `Le debes a ${debt.name}`,
      detail: debt.direction === 'me-deben' ? 'Hay un cobro vencido.' : 'Hay un pago vencido.',
    })
  }
  for (const row of stockRows(data, today)) {
    if (!row.lowMargin) continue
    alerts.push({
      id: `margen-${foldText(row.product)}`,
      tone: 'warn',
      title: `${row.product} está bajo el margen`,
      detail: 'Todavía hay piezas y el costo no llega a la meta.',
    })
  }
  return alerts
}

export function methodForCaja(caja: Caja | undefined): Movement['method'] {
  if (caja?.kind === 'tarjeta') return 'tarjeta'
  if (caja?.kind === 'banco') return 'transferencia'
  return 'efectivo'
}

export function gananciaOn(
  movements: Movement[],
  date: string,
  wallet: WalletId | null,
): number {
  let total = 0
  for (const movement of movements) {
    if (movement.date !== date || movement.kind === 'ajuste') continue
    if (wallet && movement.wallet !== wallet) continue
    total += movement.flow === 'in' ? movement.amountCents : -movement.amountCents
  }
  return total
}

export function fixedCostsCents(envelopes: Envelope[], wallet: WalletId | null): number {
  return envelopes
    .filter((envelope) => wallet == null || envelope.wallet === wallet)
    .reduce((sum, envelope) => sum + envelope.monthlyTargetCents, 0)
}

export function salesInMonth(sales: Sale[], month: string, wallet: WalletId | null): Sale[] {
  return sales.filter((sale) => sale.date.startsWith(month) && (wallet == null || sale.wallet === wallet))
}
