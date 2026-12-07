import { useMemo, useState, type FormEvent } from 'react'
import { marginRatio, marginStatus, totalCostCents, type MarginStatus } from '../calc'
import { stockRows } from '../domain'
import { IconPlus, IconTrash } from '../icons'
import { PRODUCT_LABEL } from '../labels'
import { currentMonth, formatDayLabel, formatPercent, isISODate, parseMoneyToCents, todayISO } from '../money'
import { MARGIN_TARGETS, PRODUCT_CATEGORIES, type ProductCategory, type Purchase } from '../types'
import { useBooks, type PurchaseDraft } from '../store'
import { Confirm, EmptyState, Money, MonthBar, Sheet } from '../ui'

interface PurchaseForm {
  id?: string
  date: string
  product: string
  category: ProductCategory
  pieces: string
  unitCost: string
  supplier: string
  targetPrice: string
}

function Stock() {
  const books = useBooks()
  const rows = stockRows(books, todayISO())
  if (rows.length === 0) return null
  return (
    <article className="card">
      <h2>En existencia</h2>
      <ul className="plain-list">
        {rows.map((row) => (
          <li key={row.product}>
            <div className="category-row">
              <strong>{row.product}</strong>
              <span>{row.pieces} pzas</span>
            </div>
            <p className="hint">
              Costo <Money cents={row.costCents} hide={false} />
              {row.daysQuiet > 30 ? ` · ${row.daysQuiet} días sin venderse` : ''}
              {row.lowMargin ? ' · bajo la meta de margen' : ''}
            </p>
          </li>
        ))}
      </ul>
    </article>
  )
}

export function Compras() {
  const books = useBooks()
  const [month, setMonth] = useState(currentMonth)
  const [allMonths, setAllMonths] = useState(false)
  const [category, setCategory] = useState<ProductCategory | ''>('')
  const [form, setForm] = useState<PurchaseForm | null>(null)
  const [pendingDelete, setPendingDelete] = useState<Purchase | null>(null)

  const filtered = useMemo(() => {
    return books.purchases
      .filter((purchase) => (allMonths || purchase.date.startsWith(month)) && (!category || purchase.category === category))
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
  }, [books.purchases, allMonths, month, category])

  const lowCount = filtered.filter((purchase) => {
    const status = marginStatus(purchase.category, marginRatio(purchase.unitCostCents, purchase.targetPriceCents))
    return status === 'low' || status === 'below-cost'
  }).length

  function openNew() {
    setForm({
      date: todayISO(),
      product: '',
      category: 'iphones',
      pieces: '1',
      unitCost: '',
      supplier: '',
      targetPrice: '',
    })
  }

  function openEdit(purchase: Purchase) {
    setForm({
      id: purchase.id,
      date: purchase.date,
      product: purchase.product,
      category: purchase.category,
      pieces: String(purchase.pieces),
      unitCost: (purchase.unitCostCents / 100).toFixed(2),
      supplier: purchase.supplier,
      targetPrice: purchase.targetPriceCents ? (purchase.targetPriceCents / 100).toFixed(2) : '',
    })
  }

  return (
    <section>
      <p className="lede">Margen de lo que compras para revender. Meta: 20% en iPhones y 50% en accesorios. Lo que queda es inventario.</p>
      <Stock />
      <MonthBar month={month} onChange={setMonth} />
      {allMonths && <p className="hint">Estás viendo todos los meses.</p>}
      <div className="filters">
        <button
          type="button"
          className={allMonths ? 'chip on' : 'chip'}
          aria-pressed={allMonths}
          onClick={() => setAllMonths((value) => !value)}
        >
          Todos los meses
        </button>
        <label>
          <span className="sr-only">Categoría de producto</span>
          <select
            aria-label="Filtrar por categoría de producto"
            value={category}
            onChange={(event) => setCategory(event.target.value as ProductCategory | '')}
          >
            <option value="">Todas las líneas</option>
            {PRODUCT_CATEGORIES.map((item) => (
              <option key={item} value={item}>
                {PRODUCT_LABEL[item]}
              </option>
            ))}
          </select>
        </label>
      </div>
      {lowCount > 0 && (
        <p className="banner warn" role="status">
          {lowCount === 1 ? '1 compra está abajo de la meta.' : `${lowCount} compras están abajo de la meta.`}
        </p>
      )}
      {books.purchases.length === 0 && (
        <EmptyState
          title="Anota lo que compras para revender"
          body="Vas a ver el costo total y el margen. Si un iPhone queda abajo del 20% o un accesorio abajo del 50%, te lo marco."
        />
      )}
      {books.purchases.length > 0 && filtered.length === 0 && (
        <EmptyState title="Nada en este filtro" body="Cambia el mes o la línea de producto." />
      )}
      <ul className="cards">
        {filtered.map((purchase) => {
          const ratio = marginRatio(purchase.unitCostCents, purchase.targetPriceCents)
          const status = marginStatus(purchase.category, ratio)
          return (
            <li key={purchase.id} className="card purchase">
              <button type="button" className="purchase-main" onClick={() => openEdit(purchase)}>
                <span className="card-title">
                  <strong>{purchase.product}</strong>
                  <small>{formatDayLabel(purchase.date)}</small>
                </span>
                <MarginBadge status={status} ratio={ratio} category={purchase.category} />
                <small>
                  {PRODUCT_LABEL[purchase.category]} · {purchase.pieces} {purchase.pieces === 1 ? 'pieza' : 'piezas'}
                  {purchase.supplier ? ` · ${purchase.supplier}` : ''}
                </small>
                <span>
                  Costo <Money cents={purchase.unitCostCents} hide={false} /> c/u · total{' '}
                  <Money cents={totalCostCents(purchase.pieces, purchase.unitCostCents)} hide={false} />
                </span>
                <span>
                  Precio objetivo <Money cents={purchase.targetPriceCents} hide={false} />
                </span>
              </button>
              <button
                type="button"
                className="icon-btn danger"
                aria-label={`Borrar ${purchase.product}`}
                onClick={() => setPendingDelete(purchase)}
              >
                <IconTrash />
              </button>
            </li>
          )
        })}
      </ul>
      <div className="spacer-add" />
      {!form && (
        <div className="add-bar">
          <button type="button" className="btn btn-primary btn-block" onClick={openNew}>
            <IconPlus /> Anotar compra
          </button>
        </div>
      )}
      {form && <PurchaseSheet form={form} onClose={() => setForm(null)} onDelete={form.id ? () => {
        const purchase = books.purchases.find((row) => row.id === form.id)
        if (purchase) setPendingDelete(purchase)
      } : undefined} />}
      {pendingDelete && (
        <Confirm
          title="¿Borrar esta compra?"
          body="Se quita de este aparato. No se puede deshacer."
          confirmLabel="Borrar"
          danger
          onClose={() => setPendingDelete(null)}
          onConfirm={() => {
            const id = pendingDelete.id
            setPendingDelete(null)
            setForm(null)
            void books.removePurchase(id)
          }}
        />
      )}
    </section>
  )
}

function marginText(status: MarginStatus, ratio: number | null, category: ProductCategory): string {
  if (status === 'none' || ratio == null) return 'Pon el precio de venta para ver el margen.'
  const shown = formatPercent(ratio)
  const target = MARGIN_TARGETS[category]
  const targetLabel = target == null ? '' : formatPercent(target)
  if (status === 'below-cost') return `Margen ${shown}. Ese precio queda abajo del costo.`
  if (status === 'low') return `Margen ${shown}. La meta en ${PRODUCT_LABEL[category]} es ${targetLabel}.`
  if (status === 'meets') return `Margen ${shown}. Llegas a la meta de ${targetLabel}.`
  return `Margen ${shown}. Esta línea no tiene meta fija.`
}

function MarginBadge({
  status,
  ratio,
  category,
}: {
  status: MarginStatus
  ratio: number | null
  category: ProductCategory
}) {
  return <span className={`badge ${status}`}>{marginText(status, ratio, category)}</span>
}

function PurchaseSheet({
  form,
  onClose,
  onDelete,
}: {
  form: PurchaseForm
  onClose: () => void
  onDelete?: () => void
}) {
  const books = useBooks()
  const [draft, setDraft] = useState(form)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const pieces = /^\d+$/.test(draft.pieces) ? Number(draft.pieces) : null
  const unit = parseMoneyToCents(draft.unitCost, { allowZero: true })
  const price = draft.targetPrice.trim() ? parseMoneyToCents(draft.targetPrice, { allowZero: true }) : 0
  const total = pieces && unit != null ? totalCostCents(pieces, unit) : null
  const ratio = unit != null && price != null ? marginRatio(unit, price) : null
  const status = marginStatus(draft.category, ratio)

  function setPieces(next: number) {
    setDraft({ ...draft, pieces: String(Math.min(100_000, Math.max(1, next))) })
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!draft.product.trim()) {
      setError('¿Qué compraste?')
      return
    }
    if (!pieces) {
      setError('Las piezas tienen que ser un número entero.')
      return
    }
    if (unit == null) {
      setError('Escribe el costo por pieza. Puede ser cero.')
      return
    }
    if (price == null) {
      setError('Revisa el precio de venta.')
      return
    }
    if (!isISODate(draft.date)) {
      setError('Esa fecha no es válida.')
      return
    }
    if (!Number.isSafeInteger(pieces * unit)) {
      setError('Ese costo total es demasiado alto.')
      return
    }
    const purchase: PurchaseDraft = {
      id: draft.id,
      date: draft.date,
      product: draft.product,
      category: draft.category,
      pieces,
      unitCostCents: unit,
      supplier: draft.supplier,
      targetPriceCents: price,
    }
    setSaving(true)
    const ok = await books.savePurchaseDraft(purchase)
    setSaving(false)
    if (ok) onClose()
  }

  return (
    <Sheet title={draft.id ? 'Editar compra' : 'Anotar compra'} onClose={onClose}>
      <form onSubmit={onSubmit}>
        <label>
          Producto
          <input
            value={draft.product}
            maxLength={120}
            placeholder="Ej. iPhone 13 128 GB"
            onChange={(event) => setDraft({ ...draft, product: event.target.value })}
          />
        </label>
        <fieldset className="plain">
          <legend>Categoría</legend>
          <div className="chips">
            {PRODUCT_CATEGORIES.map((item) => (
              <button
                key={item}
                type="button"
                className={draft.category === item ? 'chip on' : 'chip'}
                aria-pressed={draft.category === item}
                onClick={() => setDraft({ ...draft, category: item })}
              >
                {PRODUCT_LABEL[item]}
              </button>
            ))}
          </div>
        </fieldset>
        <label>
          Fecha
          <input type="date" value={draft.date} onChange={(event) => setDraft({ ...draft, date: event.target.value })} />
        </label>
        <div>
          <span className="label">Piezas</span>
          <div className="stepper">
            <button type="button" aria-label="Menos piezas" onClick={() => setPieces((pieces ?? 1) - 1)}>
              −
            </button>
            <input
              inputMode="numeric"
              value={draft.pieces}
              onChange={(event) => setDraft({ ...draft, pieces: event.target.value.replace(/[^\d]/g, '') })}
            />
            <button type="button" aria-label="Más piezas" onClick={() => setPieces((pieces ?? 1) + 1)}>
              +
            </button>
          </div>
        </div>
        <label>
          Costo unitario
          <input
            inputMode="decimal"
            placeholder="0.00"
            value={draft.unitCost}
            onChange={(event) => setDraft({ ...draft, unitCost: event.target.value })}
          />
        </label>
        <p className="total-line">
          Costo total:{' '}
          {total == null ? <span className="money">—</span> : <Money cents={total} hide={false} />}
        </p>
        <label>
          Proveedor <span className="optional">opcional</span>
          <input
            value={draft.supplier}
            maxLength={120}
            onChange={(event) => setDraft({ ...draft, supplier: event.target.value })}
          />
        </label>
        <label>
          Precio de venta objetivo <span className="optional">por pieza</span>
          <input
            inputMode="decimal"
            placeholder="0.00"
            value={draft.targetPrice}
            onChange={(event) => setDraft({ ...draft, targetPrice: event.target.value })}
          />
        </label>
        <MarginBadge status={status} ratio={ratio} category={draft.category} />
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="sheet-actions">
          <button type="submit" className="btn btn-primary btn-block" disabled={saving}>
            {saving ? 'Guardando…' : 'Guardar'}
          </button>
          {onDelete && (
            <button type="button" className="btn btn-danger btn-block" onClick={onDelete}>
              Borrar
            </button>
          )}
        </div>
      </form>
    </Sheet>
  )
}
