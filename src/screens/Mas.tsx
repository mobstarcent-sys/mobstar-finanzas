import { useState, type FormEvent } from 'react'
import { go } from '../route'
import { parseMoneyToCents, todayISO } from '../money'
import { useBooks } from '../store'
import type { WalletId } from '../types'
import { Sheet } from '../ui'

const LINKS = [
  ['resumen', 'Resumen', 'El mes, las gráficas y el ahorro.'],
  ['deudas', 'Deudas', 'Me deben y debo, con abonos.'],
  ['vendedor', 'Vendedor', 'Sueldo, comisión y meta.'],
  ['recurrentes', 'Gastos recurrentes', 'Lo fijo que se confirma con un toque.'],
  ['ajustes', 'Ajustes', 'NIP, respaldo, tema y sincronización.'],
] as const

export function Mas() {
  const [transfer, setTransfer] = useState(false)
  return (
    <section className="settings">
      {LINKS.map(([route, title, detail]) => (
        <button key={route} type="button" className="card link-card" onClick={() => go(route)}>
          <strong>{title}</strong>
          <span>{detail}</span>
        </button>
      ))}
      <button type="button" className="card link-card" onClick={() => setTransfer(true)}>
        <strong>Traspaso</strong>
        <span>Mover dinero entre Negocio y Personal. No es ingreso ni gasto.</span>
      </button>
      {transfer && <Traspaso onClose={() => setTransfer(false)} />}
    </section>
  )
}

export function Recurrentes() {
  const books = useBooks()
  const wallet = books.settings.activeWallet
  const cajas = books.cajas.filter((caja) => caja.wallet === wallet && !caja.archived)
  const categories = books.categories.filter((category) => category.type === 'gasto' && !category.archived)
  const [concept, setConcept] = useState('')
  const [amount, setAmount] = useState('')
  const [cajaId, setCajaId] = useState(cajas[0]?.id ?? '')
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? '')
  const [cadence, setCadence] = useState<'mensual' | 'semanal'>('mensual')
  const [day, setDay] = useState('1')

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const amountCents = parseMoneyToCents(amount)
    if (!concept.trim() || amountCents == null) return
    const ok = await books.saveTemplate({
      wallet,
      cajaId,
      categoryId,
      concept,
      amountCents,
      cadence,
      dayOfMonth: cadence === 'mensual' ? Number(day) : null,
      weekday: cadence === 'semanal' ? Number(day) : null,
      active: true,
    })
    if (ok) setConcept('')
  }

  return (
    <section>
      <p className="lede">El día que toca, Hoy te lo pone para confirmarlo con un toque. No se anota solo.</p>
      <form className="card stack" onSubmit={onSubmit}>
        <label>
          Concepto
          <input value={concept} onChange={(event) => setConcept(event.target.value)} />
        </label>
        <label>
          Monto
          <input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} />
        </label>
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
          Categoría
          <select value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </label>
        <div className="segment">
          <button type="button" aria-pressed={cadence === 'mensual'} onClick={() => setCadence('mensual')}>
            Cada mes
          </button>
          <button type="button" aria-pressed={cadence === 'semanal'} onClick={() => setCadence('semanal')}>
            Cada semana
          </button>
        </div>
        <label>
          {cadence === 'mensual' ? 'Día del mes' : 'Día (0 domingo … 6 sábado)'}
          <input inputMode="numeric" value={day} onChange={(event) => setDay(event.target.value)} />
        </label>
        <button type="submit" className="btn btn-primary">
          Guardar plantilla
        </button>
      </form>
      <ul className="cards">
        {books.recurringTemplates
          .filter((template) => template.wallet === wallet)
          .map((template) => (
            <li key={template.id} className="card">
              <strong>{template.concept}</strong>
              <p>
                {template.cadence === 'mensual' ? `Día ${template.dayOfMonth}` : `Día ${template.weekday}`} · {template.active ? 'Activa' : 'Pausada'}
              </p>
            </li>
          ))}
      </ul>
    </section>
  )
}

function Traspaso({ onClose }: { onClose: () => void }) {
  const books = useBooks()
  const [fromCajaId, setFromCajaId] = useState('negocio-efectivo')
  const [toCajaId, setToCajaId] = useState('personal-efectivo')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('Pago del dueño')

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const amountCents = parseMoneyToCents(amount)
    if (amountCents == null) return
    const ok = await books.saveTransfer({ date: todayISO(), fromCajaId, toCajaId, amountCents, note })
    if (ok) onClose()
  }

  return (
    <Sheet title="Traspaso" onClose={onClose}>
      <form onSubmit={onSubmit}>
        <CajaSelect label="Sale de" value={fromCajaId} onChange={setFromCajaId} />
        <CajaSelect label="Entra a" value={toCajaId} onChange={setToCajaId} />
        <label>
          Monto
          <input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} />
        </label>
        <label>
          Nota
          <input value={note} onChange={(event) => setNote(event.target.value)} />
        </label>
        <button type="submit" className="btn btn-primary btn-block">
          Traspasar
        </button>
      </form>
    </Sheet>
  )
}

function CajaSelect({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const books = useBooks()
  return (
    <label>
      {label}
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {(['negocio', 'personal'] as WalletId[]).map((wallet) => (
          <optgroup key={wallet} label={wallet === 'negocio' ? 'Negocio' : 'Personal'}>
            {books.cajas
              .filter((caja) => caja.wallet === wallet)
              .map((caja) => (
                <option key={caja.id} value={caja.id}>
                  {caja.name}
                </option>
              ))}
          </optgroup>
        ))}
      </select>
    </label>
  )
}
