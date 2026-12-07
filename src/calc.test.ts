import { describe, expect, it } from 'vitest'
import {
  dailySetAsideCents,
  filterMovements,
  fixedCostStatus,
  marginRatio,
  marginStatus,
  monthTrend,
  monthsEndingAt,
  profitAfterEnvelopes,
  savingsAssignedCents,
  savingsRate,
  summarizeMonth,
  weeklySetAsideCents,
} from './calc'
import type { Category, Movement } from './types'

function movement(partial: Partial<Movement> & Pick<Movement, 'id' | 'type' | 'amountCents' | 'date'>): Movement {
  return {
    categoryId: 'gasto-renta',
    concept: '',
    method: 'efectivo',
    note: '',
    kind: 'operacion',
    flow: partial.type === 'ingreso' ? 'in' : 'out',
    wallet: 'negocio',
    cajaId: 'negocio-efectivo',
    saleId: null,
    createdAt: 1,
    updatedAt: 1,
    ...partial,
  }
}

const categories: Category[] = [
  { id: 'gasto-envios', name: 'Envíos y empaque', type: 'gasto', archived: false, sortOrder: 0 },
  { id: 'gasto-renta', name: 'Renta', type: 'gasto', archived: false, sortOrder: 1 },
  { id: 'ingreso-iphone', name: 'Ventas iPhone', type: 'ingreso', archived: false, sortOrder: 2 },
]

describe('envelopes', () => {
  it('splits a monthly target across the days of that month', () => {
    expect(dailySetAsideCents(280_000, '2026-02')).toBe(10_000)
    expect(weeklySetAsideCents(280_000, '2026-02')).toBe(70_000)
    expect(dailySetAsideCents(0, '2026-02')).toBe(0)
  })

  it('warns only when income exists and fixed costs pass it', () => {
    expect(fixedCostStatus(0, 500_000)).toBe('no-income')
    expect(fixedCostStatus(400_000, 500_000)).toBe('over')
    expect(fixedCostStatus(800_000, 500_000)).toBe('ok')
    expect(fixedCostStatus(0, 0)).toBe('ok')
    expect(profitAfterEnvelopes(800_000, 500_000)).toBe(300_000)
  })
})

describe('margin', () => {
  it('flags iPhones under 20% and accessories under 50%', () => {
    const iphoneLow = marginRatio(8_100, 10_000)
    const iphoneOk = marginRatio(8_000, 10_000)
    const accessoryLow = marginRatio(6_000, 10_000)
    const accessoryOk = marginRatio(5_000, 10_000)
    expect(iphoneOk).toBeCloseTo(0.2)
    expect(marginStatus('iphones', iphoneLow)).toBe('low')
    expect(marginStatus('iphones', iphoneOk)).toBe('meets')
    expect(marginStatus('accesorios', accessoryLow)).toBe('low')
    expect(marginStatus('accesorios', accessoryOk)).toBe('meets')
  })

  it('does not invent a target for other products, and flags selling under cost', () => {
    expect(marginStatus('ropa', marginRatio(8_000, 10_000))).toBe('open')
    expect(marginStatus('cremas', marginRatio(12_000, 10_000))).toBe('below-cost')
    expect(marginStatus('iphones', marginRatio(100, 0))).toBe('none')
  })
})

describe('month math', () => {
  const movements = [
    movement({ id: 'a', type: 'ingreso', amountCents: 1_500_000, date: '2026-12-02', categoryId: 'ingreso-iphone', createdAt: 2 }),
    movement({ id: 'b', type: 'gasto', amountCents: 800_000, date: '2026-12-03', categoryId: 'gasto-renta', createdAt: 3 }),
    movement({ id: 'c', type: 'gasto', amountCents: 20_000, date: '2026-12-04', categoryId: 'gasto-envios', concept: 'Cajas', createdAt: 4 }),
    movement({ id: 'd', type: 'gasto', amountCents: 5_000, date: '2026-11-02', categoryId: 'gasto-renta', createdAt: 1 }),
  ]

  it('summarizes one month and ranks categories', () => {
    const summary = summarizeMonth(movements, '2026-12')
    expect(summary.ingresos).toBe(1_500_000)
    expect(summary.gastos).toBe(820_000)
    expect(summary.ganancia).toBe(680_000)
    expect(summary.byCategory.map((row) => row.categoryId)).toEqual(['gasto-renta', 'gasto-envios'])
  })

  it('builds a six-month window that crosses the year', () => {
    expect(monthsEndingAt('2026-02', 4)).toEqual(['2025-11', '2025-12', '2026-01', '2026-02'])
    const trend = monthTrend(movements, '2026-12', 2)
    expect(trend).toEqual([
      { month: '2026-11', ingresos: 0, gastos: 5_000 },
      { month: '2026-12', ingresos: 1_500_000, gastos: 820_000 },
    ])
  })

  it('filters by month, category, and accent-insensitive search', () => {
    const found = filterMovements(movements, categories, {
      month: '2026-12',
      categoryId: null,
      text: 'envio',
    })
    expect(found.map((row) => row.id)).toEqual(['c'])
    const rent = filterMovements(movements, categories, {
      month: null,
      categoryId: 'gasto-renta',
      text: '',
    })
    expect(rent.map((row) => row.id)).toEqual(['b', 'd'])
  })
})

describe('savings rate', () => {
  it('uses envelopes whose name contains ahorro', () => {
    const saved = savingsAssignedCents(
      [
        { id: 'a', name: 'Ahorro' },
        { id: 'b', name: 'Ahorro emergencia' },
        { id: 'c', name: 'Renta' },
      ],
      [
        { envelopeId: 'a', month: '2026-12', amountCents: 10_000 },
        { envelopeId: 'b', month: '2026-12', amountCents: 5_000 },
        { envelopeId: 'c', month: '2026-12', amountCents: 80_000 },
        { envelopeId: 'a', month: '2026-11', amountCents: 9_000 },
      ],
      '2026-12',
    )
    expect(saved).toBe(15_000)
    expect(savingsRate(150_000, saved)).toBeCloseTo(0.1)
    expect(savingsRate(0, saved)).toBeNull()
    expect(
      savingsAssignedCents([{ id: 'c', name: 'Renta' }], [], '2026-12'),
    ).toBeNull()
  })
})
