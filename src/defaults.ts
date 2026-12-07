import { PIN_ITERATIONS } from './pin'
import type { Caja, Category, PaymentMethod, Settings, WalletId } from './types'

export const DEFAULT_BASE_PAY_CENTS = 150_000

export function defaultCajaId(wallet: WalletId, method: PaymentMethod): string {
  const kind = method === 'tarjeta' ? 'tarjeta' : method === 'transferencia' ? 'banco' : 'efectivo'
  return `${wallet}-${kind}`
}

export function defaultCajas(): Caja[] {
  const rows: Array<[WalletId, Caja['kind'], string, number]> = [
    ['negocio', 'efectivo', 'Efectivo', 0],
    ['negocio', 'banco', 'Banco', 1],
    ['negocio', 'tarjeta', 'Tarjeta', 2],
    ['personal', 'efectivo', 'Efectivo', 3],
    ['personal', 'banco', 'Banco', 4],
    ['personal', 'tarjeta', 'Tarjeta', 5],
  ]
  return rows.map(([wallet, kind, name, sortOrder]) => ({
    id: `${wallet}-${kind}`,
    wallet,
    name,
    kind,
    openingCents: 0,
    archived: false,
    sortOrder,
  }))
}

export const DEFAULT_CATEGORIES: Category[] = [
  ['gasto-renta', 'Renta', 'gasto'],
  ['gasto-sueldos', 'Sueldos', 'gasto'],
  ['gasto-comisiones', 'Comisiones', 'gasto'],
  ['gasto-luz', 'Luz', 'gasto'],
  ['gasto-internet', 'Internet', 'gasto'],
  ['gasto-publicidad', 'Publicidad', 'gasto'],
  ['gasto-envios', 'Envíos y empaque', 'gasto'],
  ['gasto-mercancia', 'Mercancía', 'gasto'],
  ['gasto-comida', 'Comida', 'gasto'],
  ['gasto-transporte', 'Transporte', 'gasto'],
  ['gasto-personal', 'Personal', 'gasto'],
  ['gasto-otros', 'Otros', 'gasto'],
  ['ingreso-iphone', 'Ventas iPhone', 'ingreso'],
  ['ingreso-accesorios', 'Accesorios', 'ingreso'],
  ['ingreso-otros', 'Otros', 'ingreso'],
].map(([id, name, type], sortOrder) => ({
  id,
  name,
  type: type as Category['type'],
  archived: false,
  sortOrder,
}))

export const SUGGESTED_ENVELOPES = [
  'Renta',
  'Sueldo vendedor',
  'Luz',
  'Internet',
  'Publicidad',
  'Pago del dueño',
  'Ahorro',
]

export function defaultSettings(): Settings {
  return {
    id: 'settings',
    pinHash: null,
    pinSalt: null,
    pinIterations: PIN_ITERATIONS,
    pinLength: null,
    hideAmounts: true,
    theme: 'system',
    lastType: 'gasto',
    lastCategoryByType: {
      gasto: 'gasto-renta',
      ingreso: 'ingreso-iphone',
    },
    lastMethod: 'efectivo',
    failedPinAttempts: 0,
    pinLockedUntil: null,
    activeWallet: 'negocio',
    salesGoalCents: null,
    payPeriod: 'quincenal',
    syncEnabled: false,
  }
}
