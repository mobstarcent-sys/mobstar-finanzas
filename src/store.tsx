import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { BackupError, buildBackup, envelopesToCsv, movementsToCsv, parseBackup, purchasesToCsv } from './backup'
import { assignmentId } from './calc'
import {
  applyBackup,
  deleteEnvelope,
  deleteMovement,
  deletePurchase,
  loadAll,
  persistApp,
  saveAssignment,
  saveCategory,
  saveEnvelope,
  saveEnvelopes,
  saveMovementBundle,
  savePurchase,
  saveSettings,
} from './db'
import { defaultCajaId, DEFAULT_BASE_PAY_CENTS } from './defaults'
import {
  confirmPending,
  recordCuadre,
  recordDebtPayment,
  recordPayroll,
  recordSale,
  recordTransfer,
  type SaleInput,
} from './domain'
import { SUGGESTED_ENVELOPES } from './defaults'
import { cleanLabel, foldText } from './money'
import { hashPin, verifyPin } from './pin'
import type {
  AppData,
  Category,
  Envelope,
  Movement,
  MovementType,
  PaymentMethod,
  ProductCategory,
  Purchase,
  Settings,
  ThemePreference,
  WalletId,
  PayPeriod,
  Debt,
  Vendor,
  CommissionRule,
  RecurringTemplate,
  Caja,
} from './types'

const UNLOCK_KEY = 'mobstar-finanzas-open'
const THEME_KEY = 'mobstar-theme'

export interface MovementDraft {
  id?: string
  date: string
  type: MovementType
  categoryId: string
  concept: string
  amountCents: number
  method: PaymentMethod
  note: string
  wallet?: WalletId
  cajaId?: string
}

export interface PurchaseDraft {
  id?: string
  date: string
  product: string
  category: ProductCategory
  pieces: number
  unitCostCents: number
  supplier: string
  targetPriceCents: number
}

interface StoreValue {
  data: AppData | null
  error: string | null
  toast: string | null
  unlocked: boolean
  dismissToast: () => void
  lock: () => void
  unlockWithPin: (pin: string) => Promise<'ok' | 'bad' | 'locked'>
  toggleHide: () => void
  setTheme: (theme: ThemePreference) => void
  setPin: (pin: string) => Promise<boolean>
  clearPin: (current: string) => Promise<boolean>
  checkPin: (pin: string) => Promise<boolean>
  saveMovement: (draft: MovementDraft) => Promise<boolean>
  removeMovement: (id: string) => Promise<boolean>
  saveCategoryName: (input: { id?: string; name: string; type: MovementType }) => Promise<boolean>
  setCategoryArchived: (id: string, archived: boolean) => Promise<boolean>
  saveEnvelopeDraft: (input: { id?: string; name: string; monthlyTargetCents: number }) => Promise<boolean>
  removeEnvelope: (id: string) => Promise<boolean>
  addSuggestedEnvelopes: () => Promise<boolean>
  setEnvelopeAmount: (envelopeId: string, month: string, amountCents: number) => Promise<boolean>
  savePurchaseDraft: (draft: PurchaseDraft) => Promise<boolean>
  removePurchase: (id: string) => Promise<boolean>
  setWallet: (wallet: WalletId) => void
  saveSale: (input: SaleInput) => Promise<boolean>
  saveCuadre: (input: { cajaId: string; date: string; countedCents: number; note: string }) => Promise<boolean>
  saveTransfer: (input: { date: string; fromCajaId: string; toCajaId: string; amountCents: number; note: string }) => Promise<boolean>
  saveDebt: (debt: Omit<Debt, 'id' | 'createdAt'>) => Promise<boolean>
  payDebt: (input: { debtId: string; date: string; amountCents: number; cajaId: string; note: string }) => Promise<boolean>
  saveVendor: (vendor: Omit<Vendor, 'id' | 'createdAt'> & { id?: string }) => Promise<boolean>
  saveRule: (rule: Omit<CommissionRule, 'id'> & { id?: string }) => Promise<boolean>
  payPayroll: (input: { vendorId: string; date: string; cajaId: string }) => Promise<boolean>
  saveTemplate: (template: Omit<RecurringTemplate, 'id'> & { id?: string }) => Promise<boolean>
  confirmRecurring: (id: string) => Promise<boolean>
  skipRecurring: (id: string) => Promise<boolean>
  setSalesGoal: (salesGoalCents: number | null) => void
  setPayPeriod: (payPeriod: PayPeriod) => void
  setSyncEnabled: (syncEnabled: boolean) => void
  saveCaja: (caja: Caja) => Promise<boolean>
  backupJson: () => string
  backupCsv: (kind: 'movimientos' | 'compras' | 'apartados') => string
  importBackup: (text: string, mode: 'merge' | 'replace') => Promise<{ ok: true; skipped: number } | { ok: false; message: string }>
}

const StoreContext = createContext<StoreValue | null>(null)

function sessionOpen(): boolean {
  try {
    return sessionStorage.getItem(UNLOCK_KEY) === '1'
  } catch {
    return false
  }
}

function sessionFlag(open: boolean) {
  try {
    if (open) sessionStorage.setItem(UNLOCK_KEY, '1')
    else sessionStorage.removeItem(UNLOCK_KEY)
  } catch {
    /* Private mode can block session storage. The lock still holds until reload. */
  }
}

function mirrorTheme(theme: ThemePreference) {
  try {
    localStorage.setItem(THEME_KEY, theme)
  } catch {
    /* The theme still lives in IndexedDB. */
  }
}

function failureMessage(error: unknown): string {
  if (error instanceof DOMException && (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED')) {
    return 'Se llenó el espacio del navegador. Baja un respaldo y borra algo viejo.'
  }
  return 'No se pudo guardar. Intenta otra vez.'
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [unlocked, setUnlocked] = useState(sessionOpen)
  const dataRef = useRef<AppData | null>(null)
  const chain = useRef(Promise.resolve())
  const toastTimer = useRef<number | null>(null)

  const showToast = (message: string) => {
    setToast(message)
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 2400)
  }

  const replace = (next: AppData) => {
    dataRef.current = next
    setData(next)
  }

  useEffect(() => {
    let cancel = false
    loadAll()
      .then((loaded) => {
        if (cancel) return
        replace(loaded)
        mirrorTheme(loaded.settings.theme)
      })
      .catch(() => {
        if (!cancel) {
          setError('Este navegador no dejó guardar datos. Ábrelo en Safari, sin modo privado.')
        }
      })
    return () => {
      cancel = true
    }
  }, [])

  const api = useMemo<StoreValue>(() => {
    const enqueue = <T,>(job: () => Promise<T>): Promise<T> => {
      const run = chain.current.then(job, job)
      chain.current = run.then(
        () => undefined,
        () => undefined,
      )
      return run
    }

    const persistSettings = async (settings: Settings, ok?: string) => {
      const current = dataRef.current
      if (!current) return false
      try {
        await saveSettings(settings)
        replace({ ...current, settings })
        if (ok) showToast(ok)
        return true
      } catch (caught) {
        showToast(failureMessage(caught))
        return false
      }
    }

    return {
      data,
      error,
      toast,
      unlocked,
      dismissToast: () => setToast(null),
      lock: () => {
        sessionFlag(false)
        setUnlocked(false)
      },
      unlockWithPin: (pin) =>
        enqueue(async () => {
          const current = dataRef.current
          if (!current?.settings.pinHash || !current.settings.pinSalt) return 'bad' as const
          const until = current.settings.pinLockedUntil
          if (until && until > Date.now()) return 'locked' as const
          const ok = await verifyPin(pin, current.settings.pinHash, current.settings.pinSalt, current.settings.pinIterations)
          if (ok) {
            const settings: Settings = { ...current.settings, failedPinAttempts: 0, pinLockedUntil: null }
            try {
              await saveSettings(settings)
              replace({ ...current, settings })
            } catch {
              /* The NIP matched. A failed counter write should not keep the owner out. */
            }
            sessionFlag(true)
            setUnlocked(true)
            return 'ok' as const
          }
          const attempts = current.settings.failedPinAttempts + 1
          const settings: Settings = {
            ...current.settings,
            failedPinAttempts: attempts >= 5 ? 0 : attempts,
            pinLockedUntil: attempts >= 5 ? Date.now() + 30_000 : current.settings.pinLockedUntil,
          }
          await saveSettings(settings)
          replace({ ...current, settings })
          const outcome: 'locked' | 'bad' = attempts >= 5 ? 'locked' : 'bad'
          return outcome
        }),
      toggleHide: () => {
        void enqueue(async () => {
          const current = dataRef.current
          if (!current) return
          await persistSettings({ ...current.settings, hideAmounts: !current.settings.hideAmounts })
        })
      },
      setTheme: (theme) => {
        void enqueue(async () => {
          const current = dataRef.current
          if (!current) return
          const saved = await persistSettings({ ...current.settings, theme })
          if (saved) mirrorTheme(theme)
        })
      },
      setPin: (pin) =>
        enqueue(async () => {
          const current = dataRef.current
          if (!current) return false
          const hashed = await hashPin(pin)
          const settings: Settings = {
            ...current.settings,
            pinHash: hashed.hash,
            pinSalt: hashed.salt,
            pinIterations: hashed.iterations,
            pinLength: pin.length,
            failedPinAttempts: 0,
            pinLockedUntil: null,
          }
          const saved = await persistSettings(settings, 'Listo. El NIP quedó activo.')
          if (saved) {
            sessionFlag(true)
            setUnlocked(true)
          }
          return saved
        }),
      checkPin: (pin) =>
        enqueue(async () => {
          const current = dataRef.current
          if (!current?.settings.pinHash || !current.settings.pinSalt) return false
          return verifyPin(pin, current.settings.pinHash, current.settings.pinSalt, current.settings.pinIterations)
        }),
      clearPin: (currentPin) =>
        enqueue(async () => {
          const current = dataRef.current
          if (!current?.settings.pinHash || !current.settings.pinSalt) return false
          const ok = await verifyPin(
            currentPin,
            current.settings.pinHash,
            current.settings.pinSalt,
            current.settings.pinIterations,
          )
          if (!ok) {
            showToast('Ese NIP no es.')
            return false
          }
          return persistSettings(
            {
              ...current.settings,
              pinHash: null,
              pinSalt: null,
              pinLength: null,
              failedPinAttempts: 0,
              pinLockedUntil: null,
            },
            'Quité el NIP.',
          )
        }),
      saveMovement: (draft) =>
        enqueue(async () => {
          const current = dataRef.current
          if (!current) return false
          const now = Date.now()
          const previous = draft.id ? current.movements.find((row) => row.id === draft.id) : undefined
          const wallet = draft.wallet ?? previous?.wallet ?? current.settings.activeWallet
          const movement: Movement = {
            id: draft.id ?? crypto.randomUUID(),
            date: draft.date,
            type: draft.type,
            kind: previous?.kind ?? 'operacion',
            flow: draft.type === 'ingreso' ? 'in' : 'out',
            wallet,
            cajaId: draft.cajaId ?? previous?.cajaId ?? defaultCajaId(wallet, draft.method),
            categoryId: draft.categoryId,
            concept: cleanLabel(draft.concept, 120),
            amountCents: draft.amountCents,
            method: draft.method,
            note: draft.note.trim().slice(0, 500),
            saleId: previous?.saleId ?? null,
            createdAt: previous?.createdAt ?? now,
            updatedAt: now,
          }
          const settings: Settings = {
            ...current.settings,
            lastType: draft.type,
            lastMethod: draft.method,
            lastCategoryByType: { ...current.settings.lastCategoryByType, [draft.type]: draft.categoryId },
          }
          try {
            await saveMovementBundle(movement, settings)
            const movements = previous
              ? current.movements.map((row) => (row.id === movement.id ? movement : row))
              : [movement, ...current.movements]
            replace({ ...current, movements, settings })
            showToast(previous ? 'Listo, ya quedó corregido.' : 'Listo, ya quedó anotado.')
            return true
          } catch (caught) {
            showToast(failureMessage(caught))
            return false
          }
        }),
      removeMovement: (id) =>
        enqueue(async () => {
          const current = dataRef.current
          if (!current) return false
          try {
            await deleteMovement(id)
            replace({ ...current, movements: current.movements.filter((row) => row.id !== id) })
            showToast('Borré ese movimiento.')
            return true
          } catch (caught) {
            showToast(failureMessage(caught))
            return false
          }
        }),
      saveCategoryName: ({ id, name, type }) =>
        enqueue(async () => {
          const current = dataRef.current
          if (!current) return false
          const clean = cleanLabel(name, 40)
          if (!clean) {
            showToast('Ponle un nombre a la categoría.')
            return false
          }
          const duplicate = current.categories.some(
            (category) =>
              category.id !== id && category.type === type && foldText(category.name) === foldText(clean),
          )
          if (duplicate) {
            showToast('Ya tienes una categoría con ese nombre, aunque esté oculta.')
            return false
          }
          const previous = id ? current.categories.find((category) => category.id === id) : undefined
          const category: Category = previous
            ? { ...previous, name: clean }
            : {
                id: crypto.randomUUID(),
                name: clean,
                type,
                archived: false,
                sortOrder: current.categories.reduce((max, row) => Math.max(max, row.sortOrder), 0) + 1,
              }
          try {
            await saveCategory(category)
            const categories = previous
              ? current.categories.map((row) => (row.id === category.id ? category : row))
              : [...current.categories, category]
            replace({ ...current, categories })
            showToast(previous ? 'Renombré la categoría.' : 'Agregué la categoría.')
            return true
          } catch (caught) {
            showToast(failureMessage(caught))
            return false
          }
        }),
      setCategoryArchived: (id, archived) =>
        enqueue(async () => {
          const current = dataRef.current
          if (!current) return false
          const previous = current.categories.find((category) => category.id === id)
          if (!previous) return false
          const category = { ...previous, archived }
          try {
            await saveCategory(category)
            replace({
              ...current,
              categories: current.categories.map((row) => (row.id === id ? category : row)),
            })
            return true
          } catch (caught) {
            showToast(failureMessage(caught))
            return false
          }
        }),
      saveEnvelopeDraft: ({ id, name, monthlyTargetCents }) =>
        enqueue(async () => {
          const current = dataRef.current
          if (!current) return false
          const clean = cleanLabel(name, 40)
          if (!clean) {
            showToast('Ponle nombre al apartado.')
            return false
          }
          const previous = id ? current.envelopes.find((envelope) => envelope.id === id) : undefined
          const envelope: Envelope = previous
            ? { ...previous, name: clean, monthlyTargetCents }
            : {
                id: crypto.randomUUID(),
                wallet: current.settings.activeWallet,
                name: clean,
                monthlyTargetCents,
                sortOrder: current.envelopes.reduce((max, row) => Math.max(max, row.sortOrder), 0) + 1,
                createdAt: Date.now(),
              }
          try {
            await saveEnvelope(envelope)
            const envelopes = previous
              ? current.envelopes.map((row) => (row.id === envelope.id ? envelope : row))
              : [...current.envelopes, envelope]
            replace({ ...current, envelopes })
            showToast(previous ? 'Actualicé el apartado.' : 'Creé el apartado.')
            return true
          } catch (caught) {
            showToast(failureMessage(caught))
            return false
          }
        }),
      removeEnvelope: (id) =>
        enqueue(async () => {
          const current = dataRef.current
          if (!current) return false
          try {
            await deleteEnvelope(id)
            replace({
              ...current,
              envelopes: current.envelopes.filter((row) => row.id !== id),
              assignments: current.assignments.filter((row) => row.envelopeId !== id),
            })
            showToast('Borré el apartado.')
            return true
          } catch (caught) {
            showToast(failureMessage(caught))
            return false
          }
        }),
      addSuggestedEnvelopes: () =>
        enqueue(async () => {
          const current = dataRef.current
          if (!current) return false
          const existing = new Set(current.envelopes.map((envelope) => foldText(envelope.name)))
          let order = current.envelopes.reduce((max, row) => Math.max(max, row.sortOrder), 0)
          const fresh: Envelope[] = []
          for (const name of SUGGESTED_ENVELOPES) {
            if (existing.has(foldText(name))) continue
            order += 1
            fresh.push({
              id: crypto.randomUUID(),
              wallet: current.settings.activeWallet,
              name,
              monthlyTargetCents: 0,
              sortOrder: order,
              createdAt: Date.now(),
            })
          }
          if (fresh.length === 0) {
            showToast('Esos apartados ya están.')
            return false
          }
          try {
            await saveEnvelopes(fresh)
            replace({ ...current, envelopes: [...current.envelopes, ...fresh] })
            showToast('Agregué la lista. Ahora pon las metas.')
            return true
          } catch (caught) {
            showToast(failureMessage(caught))
            return false
          }
        }),
      setEnvelopeAmount: (envelopeId, month, amountCents) =>
        enqueue(async () => {
          const current = dataRef.current
          if (!current) return false
          const id = assignmentId(envelopeId, month)
          const assignment = {
            id,
            envelopeId,
            month,
            amountCents: Math.max(0, amountCents),
            updatedAt: Date.now(),
          }
          try {
            await saveAssignment(assignment)
            const without = current.assignments.filter((row) => row.id !== id)
            replace({
              ...current,
              assignments: assignment.amountCents > 0 ? [...without, assignment] : without,
            })
            return true
          } catch (caught) {
            showToast(failureMessage(caught))
            return false
          }
        }),
      savePurchaseDraft: (draft) =>
        enqueue(async () => {
          const current = dataRef.current
          if (!current) return false
          const now = Date.now()
          const previous = draft.id ? current.purchases.find((row) => row.id === draft.id) : undefined
          const purchase: Purchase = {
            id: draft.id ?? crypto.randomUUID(),
            wallet: previous?.wallet ?? 'negocio',
            date: draft.date,
            product: cleanLabel(draft.product, 120),
            category: draft.category,
            pieces: draft.pieces,
            unitCostCents: draft.unitCostCents,
            supplier: cleanLabel(draft.supplier, 120),
            targetPriceCents: draft.targetPriceCents,
            createdAt: previous?.createdAt ?? now,
            updatedAt: now,
          }
          try {
            await savePurchase(purchase)
            const purchases = previous
              ? current.purchases.map((row) => (row.id === purchase.id ? purchase : row))
              : [purchase, ...current.purchases]
            replace({ ...current, purchases })
            showToast(previous ? 'Actualicé la compra.' : 'Anoté la compra.')
            return true
          } catch (caught) {
            showToast(failureMessage(caught))
            return false
          }
        }),
      removePurchase: (id) =>
        enqueue(async () => {
          const current = dataRef.current
          if (!current) return false
          try {
            await deletePurchase(id)
            replace({ ...current, purchases: current.purchases.filter((row) => row.id !== id) })
            showToast('Borré esa compra.')
            return true
          } catch (caught) {
            showToast(failureMessage(caught))
            return false
          }
        }),
      setWallet: (wallet: WalletId) => {
        void enqueue(async () => {
          const current = dataRef.current
          if (!current) return
          await persistSettings({ ...current.settings, activeWallet: wallet })
        })
      },
      saveSale: (input: SaleInput) =>
        enqueue(async () => {
          const current = dataRef.current
          if (!current) return false
          const result = recordSale(current, input)
          if (!result.ok) {
            showToast(result.error)
            return false
          }
          try {
            await persistApp(result.data)
            replace(result.data)
            showToast('Listo, ya quedó la venta.')
            return true
          } catch (caught) {
            showToast(failureMessage(caught))
            return false
          }
        }),
      saveCuadre: (input: { cajaId: string; date: string; countedCents: number; note: string }) =>
        enqueue(async () => {
          const current = dataRef.current
          if (!current) return false
          const result = recordCuadre(current, input)
          if (!result.ok) {
            showToast(result.error)
            return false
          }
          try {
            await persistApp(result.data)
            replace(result.data)
            showToast('Cuadre guardado.')
            return true
          } catch (caught) {
            showToast(failureMessage(caught))
            return false
          }
        }),
      saveTransfer: (input: { date: string; fromCajaId: string; toCajaId: string; amountCents: number; note: string }) =>
        enqueue(async () => {
          const current = dataRef.current
          if (!current) return false
          const result = recordTransfer(current, input)
          if (!result.ok) {
            showToast(result.error)
            return false
          }
          try {
            await persistApp(result.data)
            replace(result.data)
            showToast('Traspaso anotado. No cuenta como ingreso ni gasto.')
            return true
          } catch (caught) {
            showToast(failureMessage(caught))
            return false
          }
        }),
      saveDebt: (debt: Omit<Debt, 'id' | 'createdAt'>) =>
        enqueue(async () => {
          const current = dataRef.current
          if (!current) return false
          const next = { ...current, debts: [{ ...debt, id: crypto.randomUUID(), createdAt: Date.now() }, ...current.debts] }
          try {
            await persistApp(next)
            replace(next)
            showToast('Anoté la deuda.')
            return true
          } catch (caught) {
            showToast(failureMessage(caught))
            return false
          }
        }),
      payDebt: (input: { debtId: string; date: string; amountCents: number; cajaId: string; note: string }) =>
        enqueue(async () => {
          const current = dataRef.current
          if (!current) return false
          const result = recordDebtPayment(current, input)
          if (!result.ok) {
            showToast(result.error)
            return false
          }
          try {
            await persistApp(result.data)
            replace(result.data)
            showToast('Abono anotado.')
            return true
          } catch (caught) {
            showToast(failureMessage(caught))
            return false
          }
        }),
      saveVendor: (vendor: Omit<Vendor, 'id' | 'createdAt'> & { id?: string }) =>
        enqueue(async () => {
          const current = dataRef.current
          if (!current) return false
          const previous = vendor.id ? current.vendors.find((row) => row.id === vendor.id) : undefined
          const nextVendor: Vendor = previous
            ? { ...previous, ...vendor, id: previous.id, createdAt: previous.createdAt }
            : { ...vendor, id: crypto.randomUUID(), createdAt: Date.now(), basePayCents: vendor.basePayCents || DEFAULT_BASE_PAY_CENTS }
          const vendors = previous
            ? current.vendors.map((row) => (row.id === nextVendor.id ? nextVendor : row))
            : [...current.vendors, nextVendor]
          try {
            await persistApp({ ...current, vendors })
            replace({ ...current, vendors })
            showToast(previous ? 'Actualicé al vendedor.' : 'Agregué al vendedor.')
            return true
          } catch (caught) {
            showToast(failureMessage(caught))
            return false
          }
        }),
      saveRule: (rule: Omit<CommissionRule, 'id'> & { id?: string }) =>
        enqueue(async () => {
          const current = dataRef.current
          if (!current) return false
          const nextRule: CommissionRule = { ...rule, id: rule.id ?? crypto.randomUUID() }
          const rules = rule.id
            ? current.commissionRules.map((row) => (row.id === nextRule.id ? nextRule : row))
            : [...current.commissionRules, nextRule]
          try {
            await persistApp({ ...current, commissionRules: rules })
            replace({ ...current, commissionRules: rules })
            showToast('Guardé la comisión.')
            return true
          } catch (caught) {
            showToast(failureMessage(caught))
            return false
          }
        }),
      payPayroll: (input: { vendorId: string; date: string; cajaId: string }) =>
        enqueue(async () => {
          const current = dataRef.current
          if (!current) return false
          const result = recordPayroll(current, input)
          if (!result.ok) {
            showToast(result.error)
            return false
          }
          try {
            await persistApp(result.data)
            replace(result.data)
            showToast('Nómina pagada.')
            return true
          } catch (caught) {
            showToast(failureMessage(caught))
            return false
          }
        }),
      saveTemplate: (template: Omit<RecurringTemplate, 'id'> & { id?: string }) =>
        enqueue(async () => {
          const current = dataRef.current
          if (!current) return false
          const next = { ...template, id: template.id ?? crypto.randomUUID() }
          const recurringTemplates = template.id
            ? current.recurringTemplates.map((row) => (row.id === next.id ? next : row))
            : [...current.recurringTemplates, next]
          try {
            await persistApp({ ...current, recurringTemplates })
            replace({ ...current, recurringTemplates })
            showToast('Guardé el gasto recurrente.')
            return true
          } catch (caught) {
            showToast(failureMessage(caught))
            return false
          }
        }),
      confirmRecurring: (id: string) =>
        enqueue(async () => {
          const current = dataRef.current
          if (!current) return false
          const result = confirmPending(current, id)
          if (!result.ok) {
            showToast(result.error)
            return false
          }
          try {
            await persistApp(result.data)
            replace(result.data)
            showToast('Gasto confirmado.')
            return true
          } catch (caught) {
            showToast(failureMessage(caught))
            return false
          }
        }),
      skipRecurring: (id: string) =>
        enqueue(async () => {
          const current = dataRef.current
          if (!current) return false
          const recurringPendings = current.recurringPendings.map((row) =>
            row.id === id ? { ...row, status: 'omitido' as const } : row,
          )
          try {
            await persistApp({ ...current, recurringPendings })
            replace({ ...current, recurringPendings })
            return true
          } catch (caught) {
            showToast(failureMessage(caught))
            return false
          }
        }),
      setSalesGoal: (salesGoalCents: number | null) => {
        void enqueue(async () => {
          const current = dataRef.current
          if (!current) return
          await persistSettings({ ...current.settings, salesGoalCents })
        })
      },
      setPayPeriod: (payPeriod: PayPeriod) => {
        void enqueue(async () => {
          const current = dataRef.current
          if (!current) return
          await persistSettings({ ...current.settings, payPeriod })
        })
      },
      setSyncEnabled: (syncEnabled: boolean) => {
        void enqueue(async () => {
          const current = dataRef.current
          if (!current) return
          await persistSettings({ ...current.settings, syncEnabled })
        })
      },
      saveCaja: (caja: Caja) =>
        enqueue(async () => {
          const current = dataRef.current
          if (!current) return false
          const exists = current.cajas.some((row) => row.id === caja.id)
          const cajas = exists ? current.cajas.map((row) => (row.id === caja.id ? caja : row)) : [...current.cajas, caja]
          try {
            await persistApp({ ...current, cajas })
            replace({ ...current, cajas })
            showToast('Caja actualizada.')
            return true
          } catch (caught) {
            showToast(failureMessage(caught))
            return false
          }
        }),
      backupJson: () => {
        const current = dataRef.current
        if (!current) return ''
        return JSON.stringify(buildBackup(current), null, 2)
      },
      backupCsv: (kind) => {
        const current = dataRef.current
        if (!current) return ''
        if (kind === 'movimientos') return movementsToCsv(current.movements, current.categories)
        if (kind === 'compras') return purchasesToCsv(current.purchases)
        return envelopesToCsv(current.envelopes, current.assignments)
      },
      importBackup: (text, mode) =>
        enqueue(async () => {
          try {
            const plan = parseBackup(text)
            await applyBackup(plan.backup, mode)
            const loaded = await loadAll()
            replace(loaded)
            mirrorTheme(loaded.settings.theme)
            showToast(mode === 'replace' ? 'Reemplacé los datos con el respaldo.' : 'Combiné el respaldo con lo que ya tenías.')
            return { ok: true as const, skipped: plan.skipped }
          } catch (caught) {
            const message = caught instanceof BackupError ? caught.message : 'No pude leer ese respaldo.'
            showToast(message)
            return { ok: false as const, message }
          }
        }),
    }
  }, [data, error, toast, unlocked])

  return <StoreContext.Provider value={api}>{children}</StoreContext.Provider>
}

export function useStore(): StoreValue {
  const value = useContext(StoreContext)
  if (!value) throw new Error('Falta el almacén')
  return value
}

export function useBooks(): AppData & StoreValue {
  const store = useStore()
  if (!store.data) throw new Error('Los datos todavía no cargan')
  return { ...store.data, ...store }
}
