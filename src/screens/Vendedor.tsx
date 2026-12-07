import { useState, type FormEvent } from 'react'
import { breakEvenRevenue, commissionDue, fixedCostsCents, periodContaining, salesInMonth, weightedMargin } from '../domain'
import { DEFAULT_BASE_PAY_CENTS } from '../defaults'
import { PRODUCT_LABEL } from '../labels'
import { formatMXN, parseMoneyToCents, todayISO } from '../money'
import { PRODUCT_CATEGORIES, type PayPeriod, type ProductCategory } from '../types'
import { useBooks } from '../store'
import { Money, Sheet } from '../ui'

export function Vendedor() {
  const books = useBooks()
  const today = todayISO()
  const wallet = books.settings.activeWallet
  const [open, setOpen] = useState(false)
  const sales = salesInMonth(books.sales, today.slice(0, 7), wallet)
  const margin = weightedMargin(sales)
  const fixed = fixedCostsCents(books.envelopes, wallet)
  const equilibrium = breakEvenRevenue(fixed, margin)
  const revenue = sales.reduce((sum, sale) => sum + sale.totalCents, 0)

  return (
    <section>
      <article className="card">
        <h2>Periodo de pago</h2>
        <p className="hint">
          El sueldo base de un vendedor empieza en {formatMXN(DEFAULT_BASE_PAY_CENTS)} por periodo. Todavía no está confirmado si ese pago es semanal o quincenal, ni los montos de comisión. Cámbialo aquí cuando lo definas.
        </p>
        <div className="segment" role="radiogroup" aria-label="Periodo de nómina">
          {(['semanal', 'quincenal'] as PayPeriod[]).map((period) => (
            <button key={period} type="button" aria-checked={books.settings.payPeriod === period} onClick={() => books.setPayPeriod(period)}>
              {period === 'semanal' ? 'Semanal' : 'Quincenal'}
            </button>
          ))}
        </div>
      </article>
      <article className="card">
        <h2>Meta de ventas</h2>
        <p>
          Este mes: <Money cents={revenue} hide={books.settings.hideAmounts} sensitive />
        </p>
        <p className="hint">
          {fixed <= 0
            ? 'Cuando tengas apartados con meta, aquí sale el punto de equilibrio.'
            : equilibrium == null
              ? 'Falta el margen de las ventas de este mes para calcular el punto de equilibrio.'
              : `Punto de equilibrio ${formatMXN(equilibrium)}. Es los gastos fijos de apartados entre el margen promedio de las ventas.`}
        </p>
        <MetaForm />
      </article>
      <button type="button" className="btn btn-primary btn-block" onClick={() => setOpen(true)}>
        Agregar vendedor
      </button>
      <ul className="cards">
        {books.vendors.map((vendor) => {
          const period = periodContaining(today, vendor.period)
          const commission = commissionDue(books.sales, books.commissionRules, vendor.id, period.start, period.end)
          return (
            <li key={vendor.id} className="card">
              <h2>{vendor.name}</h2>
              <p>
                Base <Money cents={vendor.basePayCents} hide={false} /> · {vendor.period} · comisión de este periodo{' '}
                <Money cents={commission} hide={false} />
              </p>
              <p className="hint">
                {period.start} a {period.end}
              </p>
              <ReglaForm vendorId={vendor.id} />
              <Pagar vendorId={vendor.id} />
            </li>
          )
        })}
      </ul>
      {open && <NuevoVendedor onClose={() => setOpen(false)} />}
    </section>
  )
}

function MetaForm() {
  const books = useBooks()
  const [value, setValue] = useState(books.settings.salesGoalCents ? (books.settings.salesGoalCents / 100).toFixed(2) : '')
  return (
    <form
      className="inline-form"
      onSubmit={(event) => {
        event.preventDefault()
        const cents = value.trim() ? parseMoneyToCents(value) : null
        if (value.trim() && cents == null) return
        books.setSalesGoal(cents)
      }}
    >
      <input inputMode="decimal" placeholder="Meta opcional" value={value} onChange={(event) => setValue(event.target.value)} aria-label="Meta de ventas del mes" />
      <button type="submit" className="btn btn-ghost">
        Guardar
      </button>
    </form>
  )
}

function NuevoVendedor({ onClose }: { onClose: () => void }) {
  const books = useBooks()
  const [name, setName] = useState('')
  const [base, setBase] = useState('1500')
  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const basePayCents = parseMoneyToCents(base, { allowZero: true })
    if (!name.trim() || basePayCents == null) return
    const ok = await books.saveVendor({ name, basePayCents, period: books.settings.payPeriod, active: true })
    if (ok) onClose()
  }
  return (
    <Sheet title="Vendedor" onClose={onClose}>
      <form onSubmit={onSubmit}>
        <label>
          Nombre
          <input value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <label>
          Sueldo base por periodo
          <input inputMode="decimal" value={base} onChange={(event) => setBase(event.target.value)} />
        </label>
        <button type="submit" className="btn btn-primary btn-block">
          Guardar
        </button>
      </form>
    </Sheet>
  )
}

function ReglaForm({ vendorId }: { vendorId: string }) {
  const books = useBooks()
  const [category, setCategory] = useState<ProductCategory | 'todos'>('accesorios')
  const [mode, setMode] = useState<'fijo' | 'porcentaje'>('porcentaje')
  const [value, setValue] = useState('')
  return (
    <form
      className="stack tight"
      onSubmit={(event) => {
        event.preventDefault()
        if (mode === 'porcentaje') {
          const percent = Number(value)
          if (!Number.isFinite(percent) || percent < 0 || percent > 100) return
          void books.saveRule({ vendorId, category, mode, amountCents: 0, percentBps: Math.round(percent * 100) })
        } else {
          const amountCents = parseMoneyToCents(value, { allowZero: true })
          if (amountCents == null) return
          void books.saveRule({ vendorId, category, mode, amountCents, percentBps: 0 })
        }
        setValue('')
      }}
    >
      <div className="split">
        <label>
          Comisión
          <select value={category} onChange={(event) => setCategory(event.target.value as ProductCategory | 'todos')}>
            <option value="todos">Todas</option>
            {PRODUCT_CATEGORIES.map((item) => (
              <option key={item} value={item}>
                {PRODUCT_LABEL[item]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Tipo
          <select value={mode} onChange={(event) => setMode(event.target.value as 'fijo' | 'porcentaje')}>
            <option value="porcentaje">Porcentaje</option>
            <option value="fijo">Pesos por pieza</option>
          </select>
        </label>
      </div>
      <div className="inline-form">
        <input value={value} placeholder={mode === 'porcentaje' ? '10' : '50'} onChange={(event) => setValue(event.target.value)} aria-label="Valor de la comisión" />
        <button type="submit" className="btn btn-ghost">
          Agregar
        </button>
      </div>
    </form>
  )
}

function Pagar({ vendorId }: { vendorId: string }) {
  const books = useBooks()
  const cajas = books.cajas.filter((caja) => caja.wallet === books.settings.activeWallet && !caja.archived)
  const [cajaId, setCajaId] = useState(cajas[0]?.id ?? '')
  return (
    <div className="inline-form">
      <select value={cajaId} aria-label="Caja de la nómina" onChange={(event) => setCajaId(event.target.value)}>
        {cajas.map((caja) => (
          <option key={caja.id} value={caja.id}>
            {caja.name}
          </option>
        ))}
      </select>
      <button type="button" className="btn btn-primary" onClick={() => void books.payPayroll({ vendorId, date: todayISO(), cajaId })}>
        Pagar nómina
      </button>
    </div>
  )
}
