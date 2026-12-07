import { describe, expect, it } from 'vitest'
import { defaultCajas, defaultSettings } from './defaults'
import {
  allocateFifo,
  breakEvenRevenue,
  cajaBalance,
  commissionDue,
  commissionFor,
  confirmPending,
  debtBalance,
  envelopeBehind,
  gananciaOn,
  isOverdue,
  latestOccurrence,
  normalizeData,
  periodContaining,
  recordCuadre,
  recordPayroll,
  recordSale,
  recordTransfer,
  remainingPieces,
  stockRows,
  syncPendings,
  weightedMargin,
} from './domain'
import type { AppData, CommissionRule, Debt, Movement, Purchase, Sale, SaleAllocation } from './types'

function empty(): AppData {
  return {
    settings: defaultSettings(),
    categories: [],
    movements: [],
    envelopes: [],
    assignments: [],
    purchases: [],
    cajas: defaultCajas(),
    transfers: [],
    cuadres: [],
    sales: [],
    allocations: [],
    debts: [],
    debtPayments: [],
    vendors: [],
    commissionRules: [],
    payrolls: [],
    recurringTemplates: [],
    recurringPendings: [],
  }
}

function lot(partial: Partial<Purchase> & Pick<Purchase, 'id' | 'date' | 'pieces' | 'unitCostCents'>): Purchase {
  return {
    wallet: 'negocio',
    product: 'iPhone 13',
    category: 'iphones',
    supplier: '',
    targetPriceCents: 1_000_000,
    createdAt: 1,
    updatedAt: 1,
    ...partial,
  }
}

describe('inventory fifo', () => {
  it('uses the oldest lot first and keeps the newer one', () => {
    const purchases = [
      lot({ id: 'new', date: '2026-12-02', pieces: 1, unitCostCents: 900_000, createdAt: 2 }),
      lot({ id: 'old', date: '2026-11-01', pieces: 2, unitCostCents: 800_000, createdAt: 1 }),
    ]
    const first = allocateFifo(purchases, [], 'iphone 13', 1)
    expect(first.lines).toEqual([{ purchaseId: 'old', pieces: 1, unitCostCents: 800_000 }])
    expect(first.uncovered).toBe(0)
    const allocations: SaleAllocation[] = [{ id: 'a', saleId: 's', purchaseId: 'old', pieces: 1, unitCostCents: 800_000 }]
    expect(remainingPieces(purchases[1], allocations)).toBe(1)
    const second = allocateFifo(purchases, allocations, 'iPhone 13', 2)
    expect(second.lines.map((line) => line.purchaseId)).toEqual(['old', 'new'])
    expect(second.uncovered).toBe(0)
  })

  it('records a sale, drops stock, and books income without counting cost as cash out', () => {
    const data = empty()
    data.purchases = [lot({ id: 'old', date: '2026-11-01', pieces: 2, unitCostCents: 800_000 })]
    const result = recordSale(data, {
      date: '2026-12-07',
      wallet: 'negocio',
      cajaId: 'negocio-efectivo',
      product: 'iPhone 13',
      category: 'iphones',
      pieces: 1,
      unitPriceCents: 1_000_000,
      vendorId: null,
      customer: '',
    })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.data.sales[0]?.costCents).toBe(800_000)
    expect(result.data.sales[0]?.totalCents).toBe(1_000_000)
    expect(result.data.movements[0]?.amountCents).toBe(1_000_000)
    expect(result.data.movements[0]?.type).toBe('ingreso')
    const left = stockRows(result.data, '2026-12-07')
    expect(left[0]?.pieces).toBe(1)
    expect(left[0]?.costCents).toBe(800_000)
    expect(cajaBalance(result.data.cajas[0], result.data.movements, result.data.transfers)).toBe(1_000_000)
  })

  it('flags stock that has not sold in more than 30 days', () => {
    const data = empty()
    data.purchases = [lot({ id: 'old', date: '2026-10-01', pieces: 1, unitCostCents: 100 })]
    const rows = stockRows(data, '2026-12-07')
    expect(rows[0]?.daysQuiet).toBeGreaterThan(30)
  })
})

describe('cajas and cuadre', () => {
  it('moves money between wallets without touching ganancia', () => {
    const data = empty()
    data.movements = [
      movement({ id: 'in', type: 'ingreso', flow: 'in', amountCents: 500_000, cajaId: 'negocio-efectivo', date: '2026-12-07' }),
    ]
    const transferred = recordTransfer(data, {
      date: '2026-12-07',
      fromCajaId: 'negocio-efectivo',
      toCajaId: 'personal-efectivo',
      amountCents: 200_000,
      note: 'Pago del dueño',
    })
    expect(transferred.ok).toBe(true)
    if (!transferred.ok) return
    const negocio = transferred.data.cajas.find((caja) => caja.id === 'negocio-efectivo')
    const personal = transferred.data.cajas.find((caja) => caja.id === 'personal-efectivo')
    expect(cajaBalance(negocio!, transferred.data.movements, transferred.data.transfers)).toBe(300_000)
    expect(cajaBalance(personal!, transferred.data.movements, transferred.data.transfers)).toBe(200_000)
    expect(gananciaOn(transferred.data.movements, '2026-12-07', 'negocio')).toBe(500_000)
  })

  it('records the cash-count difference as an adjustment', () => {
    const data = empty()
    data.movements = [
      movement({ id: 'in', type: 'ingreso', flow: 'in', amountCents: 1_000_00, cajaId: 'negocio-efectivo', date: '2026-12-07' }),
    ]
    const result = recordCuadre(data, {
      cajaId: 'negocio-efectivo',
      date: '2026-12-07',
      countedCents: 80_000,
      note: 'Faltó en la caja',
    })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.data.cuadres[0]?.differenceCents).toBe(-20_000)
    expect(result.data.movements[0]?.kind).toBe('ajuste')
    const caja = result.data.cajas[0]
    expect(cajaBalance(caja, result.data.movements, result.data.transfers)).toBe(80_000)
    expect(gananciaOn(result.data.movements, '2026-12-07', 'negocio')).toBe(100_000)
  })
})

describe('debts, payroll, and goals', () => {
  it('keeps the open balance and marks overdue cobros', () => {
    const debt: Debt = {
      id: 'd1',
      direction: 'me-deben',
      wallet: 'negocio',
      name: 'Ana',
      concept: 'Funda',
      totalCents: 50_000,
      anticipoCents: 20_000,
      dueDate: '2026-12-01',
      note: '',
      createdAt: 1,
    }
    expect(debtBalance(debt, [])).toBe(30_000)
    expect(isOverdue(debt, [], '2026-12-07')).toBe(true)
    expect(isOverdue({ ...debt, dueDate: '2026-12-20' }, [], '2026-12-07')).toBe(false)
  })

  it('pays base plus a percent commission once per period', () => {
    const data = empty()
    data.vendors = [
      { id: 'v1', name: 'Luis', basePayCents: 150_000, period: 'quincenal', active: true, createdAt: 1 },
    ]
    const rules: CommissionRule[] = [
      { id: 'r1', vendorId: 'v1', category: 'accesorios', mode: 'porcentaje', amountCents: 0, percentBps: 1_000 },
    ]
    data.commissionRules = rules
    data.sales = [
      sale({ vendorId: 'v1', date: '2026-12-04', category: 'accesorios', pieces: 2, totalCents: 20_000 }),
    ]
    expect(commissionFor(rules, 'v1', 'accesorios', 2, 20_000)).toBe(2_000)
    expect(commissionDue(data.sales, rules, 'v1', '2026-12-01', '2026-12-15')).toBe(2_000)
    const paid = recordPayroll(data, { vendorId: 'v1', date: '2026-12-14', cajaId: 'negocio-efectivo' })
    expect(paid.ok).toBe(true)
    if (!paid.ok) return
    expect(paid.data.payrolls[0]?.totalCents).toBe(152_000)
    expect(paid.data.movements[0]?.kind).toBe('nomina')
    const again = recordPayroll(paid.data, { vendorId: 'v1', date: '2026-12-14', cajaId: 'negocio-efectivo' })
    expect(again.ok).toBe(false)
  })

  it('splits weeks from Monday and quincenas on the 1st and 16th', () => {
    expect(periodContaining('2026-12-07', 'semanal')).toEqual({ start: '2026-12-07', end: '2026-12-13' })
    expect(periodContaining('2026-12-06', 'semanal')).toEqual({ start: '2026-11-30', end: '2026-12-06' })
    expect(periodContaining('2026-12-16', 'quincenal')).toEqual({ start: '2026-12-16', end: '2026-12-31' })
  })

  it('turns fixed costs and average margin into a sales goal', () => {
    const sales: Sale[] = [sale({ totalCents: 100_000, costCents: 60_000 })]
    expect(weightedMargin(sales)).toBeCloseTo(0.4)
    expect(breakEvenRevenue(20_000, 0.4)).toBe(50_000)
    expect(breakEvenRevenue(20_000, null)).toBeNull()
  })
})

describe('recurring and migration', () => {
  it('creates one pending on the monthly day and confirms it into a gasto', () => {
    const data = empty()
    data.recurringTemplates = [
      {
        id: 'luz',
        wallet: 'negocio',
        cajaId: 'negocio-banco',
        categoryId: 'gasto-luz',
        concept: 'Luz',
        amountCents: 80_000,
        cadence: 'mensual',
        dayOfMonth: 31,
        weekday: null,
        active: true,
      },
    ]
    expect(latestOccurrence(data.recurringTemplates[0], '2026-02-10')).toBe('2026-01-31')
    const february = { ...data.recurringTemplates[0], dayOfMonth: 31 }
    expect(latestOccurrence(february, '2026-02-28')).toBe('2026-02-28')
    const ready = syncPendings(data, '2026-12-07')
    expect(ready.recurringPendings[0]?.date).toBe('2026-11-30')
    const due = syncPendings(data, '2026-12-31')
    expect(due.recurringPendings).toHaveLength(1)
    const confirmed = confirmPending(due, due.recurringPendings[0].id)
    expect(confirmed.ok).toBe(true)
    if (!confirmed.ok) return
    expect(confirmed.data.movements[0]?.concept).toBe('Luz')
    expect(confirmed.data.recurringPendings[0]?.status).toBe('confirmado')
  })

  it('puts v1 rows into the negocio wallet and the matching caja', () => {
    const legacy = {
      settings: { ...defaultSettings(), activeWallet: undefined },
      movements: [
        {
          id: 'm1',
          date: '2026-12-01',
          type: 'gasto' as const,
          categoryId: 'gasto-renta',
          concept: 'Local',
          amountCents: 100,
          method: 'transferencia' as const,
          note: '',
          createdAt: 1,
          updatedAt: 1,
        },
      ],
      envelopes: [{ id: 'e1', name: 'Renta', monthlyTargetCents: 1, sortOrder: 0, createdAt: 1 }],
      purchases: [],
      categories: [],
      assignments: [],
    }
    const normalized = normalizeData(legacy as unknown as AppData)
    expect(normalized.changed).toBe(true)
    expect(normalized.data.movements[0]?.wallet).toBe('negocio')
    expect(normalized.data.movements[0]?.cajaId).toBe('negocio-banco')
    expect(normalized.data.envelopes[0]?.wallet).toBe('negocio')
    expect(normalized.data.cajas).toHaveLength(6)
  })

  it('nags when an envelope is behind the month pace', () => {
    expect(
      envelopeBehind(
        { id: 'e', wallet: 'negocio', name: 'Renta', monthlyTargetCents: 31_000, sortOrder: 0, createdAt: 1 },
        1_000,
        '2026-12',
        '2026-12-10',
      ),
    ).toBe(true)
  })
})

function movement(partial: Partial<Movement> & Pick<Movement, 'id' | 'amountCents' | 'date'>): Movement {
  return {
    type: 'gasto',
    kind: 'operacion',
    flow: 'out',
    wallet: 'negocio',
    cajaId: 'negocio-efectivo',
    categoryId: 'gasto-otros',
    concept: '',
    method: 'efectivo',
    note: '',
    saleId: null,
    createdAt: 1,
    updatedAt: 1,
    ...partial,
  }
}

function sale(partial: Partial<Sale>): Sale {
  return {
    id: 's1',
    date: '2026-12-04',
    wallet: 'negocio',
    cajaId: 'negocio-efectivo',
    product: 'Funda',
    category: 'accesorios',
    pieces: 1,
    unitPriceCents: 20_000,
    totalCents: 20_000,
    costCents: 0,
    vendorId: null,
    customer: '',
    movementId: 'mv',
    createdAt: 1,
    ...partial,
  }
}
