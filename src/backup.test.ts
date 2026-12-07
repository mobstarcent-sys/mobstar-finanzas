import { describe, expect, it } from 'vitest'
import { buildBackup, envelopesToCsv, movementsToCsv, parseBackup, purchasesToCsv } from './backup'
import { defaultSettings } from './defaults'
import type { AppData } from './types'

function sample(): AppData {
  return {
    settings: {
      ...defaultSettings(),
      pinHash: 'secret-hash',
      pinSalt: 'secret-salt',
      pinLength: 4,
      hideAmounts: false,
      theme: 'dark',
    },
    categories: [
      { id: 'gasto-renta', name: 'Renta', type: 'gasto', archived: false, sortOrder: 0 },
    ],
    movements: [
      {
        id: 'mov-1',
        date: '2026-12-07',
        type: 'gasto',
        categoryId: 'gasto-renta',
        concept: '=cmd',
        amountCents: 800_000,
        method: 'efectivo',
        note: 'Local, "centro"',
        kind: 'operacion',
        flow: 'out',
        wallet: 'negocio',
        cajaId: 'negocio-efectivo',
        saleId: null,
        createdAt: 1,
        updatedAt: 1,
      },
    ],
    envelopes: [
      { id: 'env-ahorro', wallet: 'negocio', name: 'Ahorro', monthlyTargetCents: 200_000, sortOrder: 0, createdAt: 1 },
    ],
    assignments: [
      { id: 'env-ahorro:2026-12', envelopeId: 'env-ahorro', month: '2026-12', amountCents: 50_000, updatedAt: 2 },
    ],
    purchases: [
      {
        id: 'pur-1',
        date: '2026-12-01',
        product: 'iPhone 13',
        category: 'iphones',
        pieces: 2,
        unitCostCents: 800_000,
        supplier: 'Mayorista',
        targetPriceCents: 950_000,
        wallet: 'negocio',
        createdAt: 1,
        updatedAt: 1,
      },
    ],
    cajas: [],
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

describe('backup round trip', () => {
  it('keeps the books and leaves the NIP out', () => {
    const data = sample()
    const raw = JSON.stringify(buildBackup(data, new Date('2026-12-07T12:00:00.000Z')))
    expect(raw).not.toContain('secret-hash')
    expect(raw).not.toContain('pinHash')
    const parsed = parseBackup(raw)
    expect(parsed.skipped).toBe(0)
    expect(parsed.backup.movements).toEqual(data.movements)
    expect(parsed.backup.categories).toEqual(data.categories)
    expect(parsed.backup.envelopes).toEqual(data.envelopes)
    expect(parsed.backup.assignments).toEqual(data.assignments)
    expect(parsed.backup.purchases).toEqual(data.purchases)
    expect(parsed.backup.version).toBe(2)
    expect(parsed.backup.preferences).toEqual({
      hideAmounts: false,
      theme: 'dark',
      lastType: 'gasto',
      lastCategoryByType: { gasto: 'gasto-renta', ingreso: 'ingreso-iphone' },
      lastMethod: 'efectivo',
      activeWallet: 'negocio',
      salesGoalCents: null,
      payPeriod: 'quincenal',
      syncEnabled: false,
    })
    const again = parseBackup(JSON.stringify(parsed.backup))
    expect(again.backup.movements).toEqual(parsed.backup.movements)
  })

  it('drops broken rows and rejects a file that is not ours', () => {
    const backup = buildBackup(sample())
    const dirty = {
      ...backup,
      movements: [...backup.movements, { id: 'bad', amountCents: -1 }],
    }
    const parsed = parseBackup(JSON.stringify(dirty))
    expect(parsed.skipped).toBe(1)
    expect(parsed.backup.movements).toHaveLength(1)
    const legacy = parseBackup(
      JSON.stringify({
        app: 'mobstar-finanzas',
        version: 1,
        categories: sample().categories,
        movements: [
          {
            id: 'mov-1',
            date: '2026-12-07',
            type: 'gasto',
            categoryId: 'gasto-renta',
            concept: 'Local',
            amountCents: 100,
            method: 'efectivo',
            note: '',
            createdAt: 1,
            updatedAt: 1,
          },
        ],
        envelopes: [{ id: 'env-ahorro', name: 'Ahorro', monthlyTargetCents: 1, sortOrder: 0, createdAt: 1 }],
        assignments: [],
        purchases: [],
      }),
    )
    expect(legacy.backup.movements[0]?.wallet).toBe('negocio')
    expect(legacy.backup.movements[0]?.cajaId).toBe('negocio-efectivo')
    expect(legacy.backup.envelopes[0]?.wallet).toBe('negocio')
    expect(() => parseBackup('{"app":"other"}')).toThrow(/no es un respaldo/)
    expect(() => parseBackup('{')).toThrow(/JSON/)
  })
})

describe('csv', () => {
  it('escapes formulas and quotes', () => {
    const data = sample()
    const csv = movementsToCsv(data.movements, data.categories)
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    expect(csv).toContain("'=cmd")
    expect(csv).toContain('"Local, ""centro"""')
    expect(csv).toContain('8000.00')
    const purchases = purchasesToCsv(data.purchases)
    expect(purchases).toContain('iPhone 13')
    expect(purchases).toContain('16000.00')
    expect(purchases).toContain('15.8')
    const envelopes = envelopesToCsv(data.envelopes, data.assignments)
    expect(envelopes).toContain('Ahorro')
    expect(envelopes).toContain('2026-12')
    expect(envelopes).toContain('500.00')
  })
})
