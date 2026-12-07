import { useState, type FormEvent } from 'react'
import { cajaBalance, stockRows } from '../domain'
import { PRODUCT_LABEL } from '../labels'
import { parseMoneyToCents, todayISO } from '../money'
import { PRODUCT_CATEGORIES, type ProductCategory } from '../types'
import { useBooks } from '../store'
import { Money, Sheet } from '../ui'
import type { QuickAction } from '../route'

export function Acciones({ action, onClose }: { action: QuickAction; onClose: () => void }) {
  if (action === 'gasto') return <GastoRapido onClose={onClose} />
  if (action === 'venta') return <VentaRapida onClose={onClose} />
  if (action === 'cuadre') return <CuadreRapido onClose={onClose} />
  return <CompraRapida onClose={onClose} />
}

function GastoRapido({ onClose }: { onClose: () => void }) {
  const books = useBooks()
  const wallet = books.settings.activeWallet
  const cajas = books.cajas.filter((caja) => caja.wallet === wallet && !caja.archived)
  const categories = books.categories.filter((category) => category.type === 'gasto' && !category.archived)
  const [amount, setAmount] = useState('')
  const [categoryId, setCategoryId] = useState(books.settings.lastCategoryByType.gasto ?? categories[0]?.id ?? '')
  const [cajaId, setCajaId] = useState(cajas[0]?.id ?? '')
  const [concept, setConcept] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const amountCents = parseMoneyToCents(amount)
    if (amountCents == null || !categoryId || !cajaId) {
      setError('Falta el monto, la categoría o la caja.')
      return
    }
    const caja = cajas.find((item) => item.id === cajaId)
    const ok = await books.saveMovement({
      date: todayISO(),
      type: 'gasto',
      categoryId,
      concept,
      amountCents,
      method: caja?.kind === 'tarjeta' ? 'tarjeta' : caja?.kind === 'banco' ? 'transferencia' : 'efectivo',
      note: '',
      wallet,
      cajaId,
    })
    if (ok) onClose()
  }

  return (
    <Sheet title="Anotar gasto" onClose={onClose}>
      <form onSubmit={onSubmit}>
        <label className="amount-field">
          <span>¿Cuánto?</span>
          <input inputMode="decimal" placeholder="0.00" value={amount} onChange={(event) => setAmount(event.target.value)} />
        </label>
        <div className="chips">
          {categories.map((category) => (
            <button key={category.id} type="button" className={category.id === categoryId ? 'chip on' : 'chip'} onClick={() => setCategoryId(category.id)}>
              {category.name}
            </button>
          ))}
        </div>
        <label>
          Caja
          <select value={cajaId} onChange={(event) => setCajaId(event.target.value)}>
            {cajas.map((caja) => (
              <option key={caja.id} value={caja.id}>
                {caja.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Concepto <span className="optional">opcional</span>
          <input value={concept} onChange={(event) => setConcept(event.target.value)} />
        </label>
        {error && <p className="form-error">{error}</p>}
        <button type="submit" className="btn btn-primary btn-block">
          Guardar gasto
        </button>
      </form>
    </Sheet>
  )
}

function VentaRapida({ onClose }: { onClose: () => void }) {
  const books = useBooks()
  const stock = stockRows(books, todayISO()).filter((row) => row.pieces > 0)
  const wallet = books.settings.activeWallet
  const cajas = books.cajas.filter((caja) => caja.wallet === wallet && !caja.archived)
  const [product, setProduct] = useState(stock[0]?.product ?? '')
  const [category, setCategory] = useState<ProductCategory>(stock[0]?.category ?? 'iphones')
  const [pieces, setPieces] = useState('1')
  const [price, setPrice] = useState('')
  const [cajaId, setCajaId] = useState(cajas[0]?.id ?? '')
  const [vendorId, setVendorId] = useState('')
  const [customer, setCustomer] = useState('')
  const [error, setError] = useState<string | null>(null)

  function chooseProduct(name: string) {
    const row = stock.find((item) => item.product === name)
    setProduct(name)
    if (row) setCategory(row.category)
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const unitPriceCents = parseMoneyToCents(price)
    const count = Number(pieces)
    if (!product.trim() || unitPriceCents == null || !Number.isInteger(count) || count < 1) {
      setError('Revisa producto, piezas y precio.')
      return
    }
    const ok = await books.saveSale({
      date: todayISO(),
      wallet,
      cajaId,
      product,
      category,
      pieces: count,
      unitPriceCents,
      vendorId: vendorId || null,
      customer,
    })
    if (ok) onClose()
  }

  return (
    <Sheet title="Anotar venta" onClose={onClose}>
      <form onSubmit={onSubmit}>
        <label>
          Producto en existencia
          <select value={stock.some((row) => row.product === product) ? product : ''} onChange={(event) => chooseProduct(event.target.value)}>
            <option value="">Escribir otro</option>
            {stock.map((row) => (
              <option key={row.product} value={row.product}>
                {row.product} · {row.pieces} pzas
              </option>
            ))}
          </select>
        </label>
        <label>
          Nombre
          <input value={product} onChange={(event) => setProduct(event.target.value)} />
        </label>
        <div className="chips">
          {PRODUCT_CATEGORIES.map((item) => (
            <button key={item} type="button" className={item === category ? 'chip on' : 'chip'} onClick={() => setCategory(item)}>
              {PRODUCT_LABEL[item]}
            </button>
          ))}
        </div>
        <div className="split">
          <label>
            Piezas
            <input inputMode="numeric" value={pieces} onChange={(event) => setPieces(event.target.value.replace(/[^\d]/g, ''))} />
          </label>
          <label>
            Precio por pieza
            <input inputMode="decimal" placeholder="0.00" value={price} onChange={(event) => setPrice(event.target.value)} />
          </label>
        </div>
        <label>
          Caja
          <select value={cajaId} onChange={(event) => setCajaId(event.target.value)}>
            {cajas.map((caja) => (
              <option key={caja.id} value={caja.id}>
                {caja.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Vendedor <span className="optional">opcional</span>
          <select value={vendorId} onChange={(event) => setVendorId(event.target.value)}>
            <option value="">Sin vendedor</option>
            {books.vendors.filter((vendor) => vendor.active).map((vendor) => (
              <option key={vendor.id} value={vendor.id}>
                {vendor.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Cliente <span className="optional">opcional</span>
          <input value={customer} onChange={(event) => setCustomer(event.target.value)} />
        </label>
        <p className="hint">Si hay lotes de ese producto, el costo sale del más antiguo. La ganancia es precio menos ese costo.</p>
        {error && <p className="form-error">{error}</p>}
        <button type="submit" className="btn btn-primary btn-block">
          Guardar venta
        </button>
      </form>
    </Sheet>
  )
}

function CuadreRapido({ onClose }: { onClose: () => void }) {
  const books = useBooks()
  const wallet = books.settings.activeWallet
  const cajas = books.cajas.filter((caja) => caja.wallet === wallet && !caja.archived)
  const [cajaId, setCajaId] = useState(cajas.find((caja) => caja.kind === 'efectivo')?.id ?? cajas[0]?.id ?? '')
  const [counted, setCounted] = useState('')
  const [note, setNote] = useState('')
  const caja = cajas.find((item) => item.id === cajaId)
  const expected = caja ? cajaBalance(caja, books.movements, books.transfers) : 0
  const countedCents = parseMoneyToCents(counted, { allowZero: true })
  const diff = countedCents == null ? null : countedCents - expected

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (countedCents == null) return
    const ok = await books.saveCuadre({ cajaId, date: todayISO(), countedCents, note })
    if (ok) onClose()
  }

  return (
    <Sheet title="Cuadre de caja" onClose={onClose}>
      <form onSubmit={onSubmit}>
        <label>
          Caja
          <select value={cajaId} onChange={(event) => setCajaId(event.target.value)}>
            {cajas.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <p>
          Esperado: <Money cents={expected} hide={false} />
        </p>
        <label>
          Contado
          <input inputMode="decimal" placeholder="0.00" value={counted} onChange={(event) => setCounted(event.target.value)} />
        </label>
        {diff != null && (
          <p className={diff === 0 ? 'hint' : 'form-error'}>
            Diferencia: <Money cents={diff} hide={false} />
          </p>
        )}
        <label>
          Nota
          <input value={note} onChange={(event) => setNote(event.target.value)} />
        </label>
        <button type="submit" className="btn btn-primary btn-block">
          Guardar cuadre
        </button>
        {books.cuadres.filter((row) => cajas.some((item) => item.id === row.cajaId)).slice(0, 5).length > 0 && (
          <ul className="plain-list">
            {books.cuadres
              .filter((row) => cajas.some((item) => item.id === row.cajaId))
              .slice(0, 5)
              .map((row) => (
                <li key={row.id}>
                  {row.date}: diferencia <Money cents={row.differenceCents} hide={false} />
                </li>
              ))}
          </ul>
        )}
      </form>
    </Sheet>
  )
}

function CompraRapida({ onClose }: { onClose: () => void }) {
  const books = useBooks()
  const [product, setProduct] = useState('')
  const [category, setCategory] = useState<ProductCategory>('iphones')
  const [pieces, setPieces] = useState('1')
  const [cost, setCost] = useState('')
  const [price, setPrice] = useState('')
  const [supplier, setSupplier] = useState('')

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const unitCostCents = parseMoneyToCents(cost, { allowZero: true })
    const targetPriceCents = price.trim() ? parseMoneyToCents(price, { allowZero: true }) : 0
    const count = Number(pieces)
    if (!product.trim() || unitCostCents == null || targetPriceCents == null || !Number.isInteger(count) || count < 1) return
    const ok = await books.savePurchaseDraft({
      date: todayISO(),
      product,
      category,
      pieces: count,
      unitCostCents,
      supplier,
      targetPriceCents,
    })
    if (ok) onClose()
  }

  return (
    <Sheet title="Compra de mercancía" onClose={onClose}>
      <form onSubmit={onSubmit}>
        <label>
          Producto
          <input value={product} onChange={(event) => setProduct(event.target.value)} />
        </label>
        <div className="chips">
          {PRODUCT_CATEGORIES.map((item) => (
            <button key={item} type="button" className={item === category ? 'chip on' : 'chip'} onClick={() => setCategory(item)}>
              {PRODUCT_LABEL[item]}
            </button>
          ))}
        </div>
        <label>
          Piezas
          <input inputMode="numeric" value={pieces} onChange={(event) => setPieces(event.target.value.replace(/[^\d]/g, ''))} />
        </label>
        <label>
          Costo unitario
          <input inputMode="decimal" value={cost} onChange={(event) => setCost(event.target.value)} />
        </label>
        <label>
          Precio de venta objetivo
          <input inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} />
        </label>
        <label>
          Proveedor <span className="optional">opcional</span>
          <input value={supplier} onChange={(event) => setSupplier(event.target.value)} />
        </label>
        <button type="submit" className="btn btn-primary btn-block">
          Guardar compra
        </button>
      </form>
    </Sheet>
  )
}
