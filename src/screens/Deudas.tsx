import { useState, type FormEvent } from 'react'
import { debtBalance, isOverdue } from '../domain'
import { parseMoneyToCents, todayISO } from '../money'
import type { DebtDirection } from '../types'
import { useBooks } from '../store'
import { EmptyState, Money, Sheet } from '../ui'

export function Deudas() {
  const books = useBooks()
  const wallet = books.settings.activeWallet
  const today = todayISO()
  const [open, setOpen] = useState(false)
  const [payId, setPayId] = useState<string | null>(null)
  const rows = books.debts.filter((debt) => debt.wallet === wallet)

  return (
    <section>
      <p className="lede">Me deben es lo que te van a pagar. Debo es lo que tú tienes que cubrir. Un abono entra o sale de la caja que elijas.</p>
      <button type="button" className="btn btn-primary btn-block" onClick={() => setOpen(true)}>
        Anotar deuda
      </button>
      {rows.length === 0 && (
        <EmptyState title="Sin deudas en esta cartera" body="Cuando vendas a crédito o te fíen mercancía, anótalo aquí para ver el saldo y la fecha." />
      )}
      <ul className="cards">
        {rows.map((debt) => {
          const openBalance = debtBalance(debt, books.debtPayments)
          const late = isOverdue(debt, books.debtPayments, today)
          return (
            <li key={debt.id} className="card">
              <div className="card-title">
                <h2>{debt.name}</h2>
                <span>{debt.direction === 'me-deben' ? 'Me deben' : 'Debo'}</span>
              </div>
              <p>{debt.concept}</p>
              <p>
                Saldo <Money cents={openBalance} hide={debt.direction === 'me-deben' && books.settings.hideAmounts} sensitive={debt.direction === 'me-deben'} />
                {' · compromiso '}
                {debt.dueDate}
              </p>
              {late && <p className="banner bad">Vencido</p>}
              {openBalance > 0 && (
                <button type="button" className="btn btn-ghost" onClick={() => setPayId(debt.id)}>
                  Abonar
                </button>
              )}
            </li>
          )
        })}
      </ul>
      {open && <NuevaDeuda onClose={() => setOpen(false)} />}
      {payId && <Abono debtId={payId} onClose={() => setPayId(null)} />}
    </section>
  )
}

function NuevaDeuda({ onClose }: { onClose: () => void }) {
  const books = useBooks()
  const [direction, setDirection] = useState<DebtDirection>('me-deben')
  const [name, setName] = useState('')
  const [concept, setConcept] = useState('')
  const [total, setTotal] = useState('')
  const [anticipo, setAnticipo] = useState('')
  const [dueDate, setDueDate] = useState(todayISO())

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const totalCents = parseMoneyToCents(total)
    const anticipoCents = parseMoneyToCents(anticipo, { allowZero: true }) ?? 0
    if (!name.trim() || totalCents == null || anticipoCents > totalCents) return
    const ok = await books.saveDebt({
      direction,
      wallet: books.settings.activeWallet,
      name,
      concept,
      totalCents,
      anticipoCents,
      dueDate,
      note: '',
    })
    if (ok) onClose()
  }

  return (
    <Sheet title="Nueva deuda" onClose={onClose}>
      <form onSubmit={onSubmit}>
        <div className="segment">
          <button type="button" aria-pressed={direction === 'me-deben'} onClick={() => setDirection('me-deben')}>
            Me deben
          </button>
          <button type="button" aria-pressed={direction === 'debo'} onClick={() => setDirection('debo')}>
            Debo
          </button>
        </div>
        <label>
          Nombre
          <input value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <label>
          Concepto
          <input value={concept} onChange={(event) => setConcept(event.target.value)} />
        </label>
        <label>
          Total
          <input inputMode="decimal" value={total} onChange={(event) => setTotal(event.target.value)} />
        </label>
        <label>
          Anticipo
          <input inputMode="decimal" value={anticipo} onChange={(event) => setAnticipo(event.target.value)} />
        </label>
        <label>
          Fecha compromiso
          <input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
        </label>
        <button type="submit" className="btn btn-primary btn-block">
          Guardar
        </button>
      </form>
    </Sheet>
  )
}

function Abono({ debtId, onClose }: { debtId: string; onClose: () => void }) {
  const books = useBooks()
  const debt = books.debts.find((item) => item.id === debtId)
  const cajas = books.cajas.filter((caja) => caja.wallet === debt?.wallet && !caja.archived)
  const [amount, setAmount] = useState('')
  const [cajaId, setCajaId] = useState(cajas[0]?.id ?? '')
  if (!debt) return null

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const amountCents = parseMoneyToCents(amount)
    if (amountCents == null) return
    const ok = await books.payDebt({ debtId, date: todayISO(), amountCents, cajaId, note: '' })
    if (ok) onClose()
  }

  return (
    <Sheet title={`Abono a ${debt.name}`} onClose={onClose}>
      <form onSubmit={onSubmit}>
        <p>
          Saldo <Money cents={debtBalance(debt, books.debtPayments)} hide={false} />
        </p>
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
        <button type="submit" className="btn btn-primary btn-block">
          Registrar abono
        </button>
      </form>
    </Sheet>
  )
}
