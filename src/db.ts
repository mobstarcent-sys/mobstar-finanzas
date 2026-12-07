import { DEFAULT_CATEGORIES, defaultCajas, defaultSettings } from './defaults'
import { normalizeData, syncPendings } from './domain'
import { todayISO } from './money'
import type {
  AppData,
  Category,
  Envelope,
  EnvelopeAssignment,
  Movement,
  Purchase,
  Settings,
} from './types'
import type { BackupV1 } from './backup'

const DB_NAME = 'mobstar-finanzas'
const DB_VERSION = 2
const STORES = [
  'settings',
  'categories',
  'movements',
  'envelopes',
  'assignments',
  'purchases',
  'cajas',
  'transfers',
  'cuadres',
  'sales',
  'allocations',
  'debts',
  'debtPayments',
  'vendors',
  'commissionRules',
  'payrolls',
  'recurringTemplates',
  'recurringPendings',
] as const

let databasePromise: Promise<IDBDatabase> | null = null
let readyPromise: Promise<void> | null = null

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('No se pudo leer la base local'))
  })
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error ?? new Error('No se pudo guardar'))
    transaction.onabort = () => reject(transaction.error ?? new Error('Se canceló el guardado'))
  })
}

function openDatabase(): Promise<IDBDatabase> {
  if (!databasePromise) {
    databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION)
      request.onupgradeneeded = () => {
        const db = request.result
        for (const name of STORES) {
          if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: 'id' })
        }
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => {
        databasePromise = null
        reject(request.error ?? new Error('IndexedDB no está disponible'))
      }
    })
  }
  return databasePromise
}

async function seedIfNeeded(db: IDBDatabase): Promise<void> {
  const read = db.transaction('settings', 'readonly')
  const readDone = transactionDone(read)
  const existing = await requestToPromise(read.objectStore('settings').get('settings'))
  await readDone
  if (existing) return

  const write = db.transaction(['settings', 'categories', 'cajas'], 'readwrite')
  const writeDone = transactionDone(write)
  for (const category of DEFAULT_CATEGORIES) write.objectStore('categories').put(category)
  for (const caja of defaultCajas()) write.objectStore('cajas').put(caja)
  write.objectStore('settings').put(defaultSettings())
  await writeDone
}

async function ensureReady(): Promise<IDBDatabase> {
  const db = await openDatabase()
  if (!readyPromise) {
    readyPromise = seedIfNeeded(db).catch((error) => {
      readyPromise = null
      throw error
    })
  }
  await readyPromise
  return db
}

export async function loadAll(): Promise<AppData> {
  const db = await ensureReady()
  const tx = db.transaction([...STORES], 'readonly')
  const done = transactionDone(tx)
  const [settings, categories, movements, envelopes, assignments, purchases, cajas, transfers, cuadres, sales, allocations, debts, debtPayments, vendors, commissionRules, payrolls, recurringTemplates, recurringPendings] = await Promise.all([
    requestToPromise<Settings | undefined>(tx.objectStore('settings').get('settings')),
    requestToPromise<Category[]>(tx.objectStore('categories').getAll()),
    requestToPromise<Movement[]>(tx.objectStore('movements').getAll()),
    requestToPromise<Envelope[]>(tx.objectStore('envelopes').getAll()),
    requestToPromise<EnvelopeAssignment[]>(tx.objectStore('assignments').getAll()),
    requestToPromise<Purchase[]>(tx.objectStore('purchases').getAll()),
    requestToPromise<AppData['cajas']>(tx.objectStore('cajas').getAll()),
    requestToPromise<AppData['transfers']>(tx.objectStore('transfers').getAll()),
    requestToPromise<AppData['cuadres']>(tx.objectStore('cuadres').getAll()),
    requestToPromise<AppData['sales']>(tx.objectStore('sales').getAll()),
    requestToPromise<AppData['allocations']>(tx.objectStore('allocations').getAll()),
    requestToPromise<AppData['debts']>(tx.objectStore('debts').getAll()),
    requestToPromise<AppData['debtPayments']>(tx.objectStore('debtPayments').getAll()),
    requestToPromise<AppData['vendors']>(tx.objectStore('vendors').getAll()),
    requestToPromise<AppData['commissionRules']>(tx.objectStore('commissionRules').getAll()),
    requestToPromise<AppData['payrolls']>(tx.objectStore('payrolls').getAll()),
    requestToPromise<AppData['recurringTemplates']>(tx.objectStore('recurringTemplates').getAll()),
    requestToPromise<AppData['recurringPendings']>(tx.objectStore('recurringPendings').getAll()),
  ])
  await done
  if (!settings) throw new Error('No encontré la configuración en este aparato.')
  const normalized = normalizeData({
    settings,
    categories,
    movements,
    envelopes,
    assignments,
    purchases,
    cajas,
    transfers,
    cuadres,
    sales,
    allocations,
    debts,
    debtPayments,
    vendors,
    commissionRules,
    payrolls,
    recurringTemplates,
    recurringPendings,
  })
  const withPendings = syncPendings(normalized.data, todayISO())
  if (normalized.changed || withPendings !== normalized.data) await persistApp(withPendings)
  return withPendings
}

export async function persistApp(data: AppData): Promise<void> {
  const db = await ensureReady()
  const tx = db.transaction([...STORES], 'readwrite')
  const done = transactionDone(tx)
  for (const name of STORES) tx.objectStore(name).clear()
  tx.objectStore('settings').put(data.settings)
  for (const row of data.categories) tx.objectStore('categories').put(row)
  for (const row of data.movements) tx.objectStore('movements').put(row)
  for (const row of data.envelopes) tx.objectStore('envelopes').put(row)
  for (const row of data.assignments) tx.objectStore('assignments').put(row)
  for (const row of data.purchases) tx.objectStore('purchases').put(row)
  for (const row of data.cajas) tx.objectStore('cajas').put(row)
  for (const row of data.transfers) tx.objectStore('transfers').put(row)
  for (const row of data.cuadres) tx.objectStore('cuadres').put(row)
  for (const row of data.sales) tx.objectStore('sales').put(row)
  for (const row of data.allocations) tx.objectStore('allocations').put(row)
  for (const row of data.debts) tx.objectStore('debts').put(row)
  for (const row of data.debtPayments) tx.objectStore('debtPayments').put(row)
  for (const row of data.vendors) tx.objectStore('vendors').put(row)
  for (const row of data.commissionRules) tx.objectStore('commissionRules').put(row)
  for (const row of data.payrolls) tx.objectStore('payrolls').put(row)
  for (const row of data.recurringTemplates) tx.objectStore('recurringTemplates').put(row)
  for (const row of data.recurringPendings) tx.objectStore('recurringPendings').put(row)
  await done
}

async function writeStores(
  names: readonly (typeof STORES)[number][],
  fill: (tx: IDBTransaction) => void,
): Promise<void> {
  const db = await ensureReady()
  const tx = db.transaction([...names], 'readwrite')
  const done = transactionDone(tx)
  fill(tx)
  await done
}

export async function saveMovementBundle(movement: Movement, settings: Settings): Promise<void> {
  await writeStores(['movements', 'settings'], (tx) => {
    tx.objectStore('movements').put(movement)
    tx.objectStore('settings').put(settings)
  })
}

export async function deleteMovement(id: string): Promise<void> {
  await writeStores(['movements'], (tx) => {
    tx.objectStore('movements').delete(id)
  })
}

export async function saveCategory(category: Category): Promise<void> {
  await writeStores(['categories'], (tx) => {
    tx.objectStore('categories').put(category)
  })
}

export async function saveEnvelope(envelope: Envelope): Promise<void> {
  await writeStores(['envelopes'], (tx) => {
    tx.objectStore('envelopes').put(envelope)
  })
}

export async function saveEnvelopes(envelopes: Envelope[]): Promise<void> {
  await writeStores(['envelopes'], (tx) => {
    for (const envelope of envelopes) tx.objectStore('envelopes').put(envelope)
  })
}

export async function deleteEnvelope(id: string): Promise<void> {
  const db = await ensureReady()
  const tx = db.transaction(['envelopes', 'assignments'], 'readwrite')
  const done = transactionDone(tx)
  tx.objectStore('envelopes').delete(id)
  const request = tx.objectStore('assignments').getAll()
  request.onsuccess = () => {
    const all = request.result as EnvelopeAssignment[]
    for (const assignment of all) {
      if (assignment.envelopeId === id) tx.objectStore('assignments').delete(assignment.id)
    }
  }
  await done
}

export async function saveAssignment(assignment: EnvelopeAssignment): Promise<void> {
  await writeStores(['assignments'], (tx) => {
    if (assignment.amountCents <= 0) tx.objectStore('assignments').delete(assignment.id)
    else tx.objectStore('assignments').put(assignment)
  })
}

export async function savePurchase(purchase: Purchase): Promise<void> {
  await writeStores(['purchases'], (tx) => {
    tx.objectStore('purchases').put(purchase)
  })
}

export async function deletePurchase(id: string): Promise<void> {
  await writeStores(['purchases'], (tx) => {
    tx.objectStore('purchases').delete(id)
  })
}

export async function saveSettings(settings: Settings): Promise<void> {
  await writeStores(['settings'], (tx) => {
    tx.objectStore('settings').put(settings)
  })
}

export async function applyBackup(backup: BackupV1, mode: 'merge' | 'replace'): Promise<void> {
  const db = await ensureReady()
  const read = db.transaction('settings', 'readonly')
  const readDone = transactionDone(read)
  const current = await requestToPromise<Settings | undefined>(read.objectStore('settings').get('settings'))
  await readDone

  const base = current ?? defaultSettings()
  const categories = backup.categories.length > 0 ? backup.categories : DEFAULT_CATEGORIES
  const nextSettings: Settings = {
    ...base,
    hideAmounts: backup.preferences.hideAmounts,
    theme: backup.preferences.theme,
    lastType: backup.preferences.lastType,
    lastCategoryByType: backup.preferences.lastCategoryByType,
    lastMethod: backup.preferences.lastMethod,
    activeWallet: backup.preferences.activeWallet,
    salesGoalCents: backup.preferences.salesGoalCents,
    payPeriod: backup.preferences.payPeriod,
    syncEnabled: backup.preferences.syncEnabled,
  }

  const tx = db.transaction([...STORES], 'readwrite')
  const done = transactionDone(tx)
  if (mode === 'replace') {
    for (const name of STORES) tx.objectStore(name).clear()
  }
  tx.objectStore('settings').put(nextSettings)
  for (const category of categories) tx.objectStore('categories').put(category)
  for (const movement of backup.movements) tx.objectStore('movements').put(movement)
  for (const envelope of backup.envelopes) tx.objectStore('envelopes').put(envelope)
  for (const assignment of backup.assignments) tx.objectStore('assignments').put(assignment)
  for (const purchase of backup.purchases) tx.objectStore('purchases').put(purchase)
  for (const row of backup.cajas) tx.objectStore('cajas').put(row)
  for (const row of backup.transfers) tx.objectStore('transfers').put(row)
  for (const row of backup.cuadres) tx.objectStore('cuadres').put(row)
  for (const row of backup.sales) tx.objectStore('sales').put(row)
  for (const row of backup.allocations) tx.objectStore('allocations').put(row)
  for (const row of backup.debts) tx.objectStore('debts').put(row)
  for (const row of backup.debtPayments) tx.objectStore('debtPayments').put(row)
  for (const row of backup.vendors) tx.objectStore('vendors').put(row)
  for (const row of backup.commissionRules) tx.objectStore('commissionRules').put(row)
  for (const row of backup.payrolls) tx.objectStore('payrolls').put(row)
  for (const row of backup.recurringTemplates) tx.objectStore('recurringTemplates').put(row)
  for (const row of backup.recurringPendings) tx.objectStore('recurringPendings').put(row)
  await done
}
