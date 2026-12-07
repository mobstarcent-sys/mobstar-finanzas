import { useMemo, useState, type FormEvent } from 'react'
import {
  assignmentAmount,
  dailySetAsideCents,
  fixedCostStatus,
  isSavingsEnvelope,
  profitAfterEnvelopes,
  summarizeMonth,
  weeklySetAsideCents,
} from '../calc'
import { currentMonth, formatMXN, parseMoneyToCents } from '../money'
import type { Envelope } from '../types'
import { useBooks } from '../store'
import { Confirm, EmptyState, Money, MonthBar, Sheet } from '../ui'

interface EnvelopeForm {
  id?: string
  name: string
  target: string
  assigned: string
}

export function Apartados() {
  const books = useBooks()
  const [month, setMonth] = useState(currentMonth)
  const [form, setForm] = useState<EnvelopeForm | null>(null)
  const [pendingDelete, setPendingDelete] = useState<Envelope | null>(null)
  const envelopes = useMemo(
    () =>
      books.envelopes
        .filter((envelope) => envelope.wallet === books.settings.activeWallet)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'es-MX')),
    [books.envelopes, books.settings.activeWallet],
  )
  const income = summarizeMonth(
    books.movements.filter((movement) => movement.wallet === books.settings.activeWallet),
    month,
  ).ingresos
  const targets = envelopes.reduce((sum, envelope) => sum + envelope.monthlyTargetCents, 0)
  const daily = envelopes.reduce((sum, envelope) => sum + dailySetAsideCents(envelope.monthlyTargetCents, month), 0)
  const weekly = envelopes.reduce((sum, envelope) => sum + weeklySetAsideCents(envelope.monthlyTargetCents, month), 0)
  const status = fixedCostStatus(income, targets)
  const left = profitAfterEnvelopes(income, targets)

  function openNew() {
    setForm({ name: '', target: '', assigned: '' })
  }

  function openEdit(envelope: Envelope) {
    const assigned = assignmentAmount(books.assignments, envelope.id, month)
    setForm({
      id: envelope.id,
      name: envelope.name,
      target: (envelope.monthlyTargetCents / 100).toFixed(2),
      assigned: (assigned / 100).toFixed(2),
    })
  }

  return (
    <section>
      <MonthBar month={month} onChange={setMonth} />
      {envelopes.length === 0 ? (
        <EmptyState
          title="Tus gastos fijos, en sobres"
          body="Renta, luz, sueldo, tu pago, ahorro. Pones la meta del mes y aquí ves cuánto apartar al día y a la semana, y cuánto te quedaría de ganancia."
          action={
            <div className="stack">
              <button type="button" className="btn btn-primary btn-block" onClick={openNew}>
                Crear el primero
              </button>
              <button type="button" className="btn btn-ghost btn-block" onClick={() => void books.addSuggestedEnvelopes()}>
                Empezar con la lista de siempre
              </button>
            </div>
          }
        />
      ) : (
        <>
          <article className="card summary-card">
            <p className="eyebrow">Este mes</p>
            <p>
              Para cubrir todas las metas: <strong>{formatMXN(daily)}</strong> al día o <strong>{formatMXN(weekly)}</strong> a la
              semana.
            </p>
            <p className="hint">Repartido entre los días de este mes. Apartar no crea un gasto: cuando pagues, anótalo en Movimientos.</p>
            <div className="split-stats">
              <div>
                <span>Ingresos</span>
                <Money cents={income} hide={books.settings.hideAmounts} sensitive />
              </div>
              <div>
                <span>Metas</span>
                <Money cents={targets} hide={false} />
              </div>
            </div>
            {income > 0 && (
              <p className="left-line">
                Si cubres todas las metas, te queda{' '}
                <Money
                cents={left}
                hide={books.settings.hideAmounts}
                sensitive
                className={!books.settings.hideAmounts && left < 0 ? 'negative' : ''}
              />
              </p>
            )}
            {income > 0 && (
              <p className="hint">Es lo que entra menos la suma de las metas. Comida, mercancía y lo demás van aparte.</p>
            )}
            {status === 'over' && (
              <p className="banner bad" role="status">
                Ojo: los apartados de este mes suman más que los ingresos. Si no entra más dinero, no alcanza para cubrirlos.
              </p>
            )}
            {status === 'no-income' && (
              <p className="banner info">Cuando anotes los ingresos del mes, te aviso si los apartados se pasan.</p>
            )}
          </article>

          <ul className="cards">
            {envelopes.map((envelope) => {
              const assigned = assignmentAmount(books.assignments, envelope.id, month)
              const day = dailySetAsideCents(envelope.monthlyTargetCents, month)
              const week = weeklySetAsideCents(envelope.monthlyTargetCents, month)
              const pct = envelope.monthlyTargetCents > 0 ? Math.min(100, Math.round((assigned / envelope.monthlyTargetCents) * 100)) : 0
              return (
                <li key={envelope.id} className="card">
                  <div className="card-title">
                    <h2>{envelope.name}</h2>
                    <button type="button" className="text-btn" onClick={() => openEdit(envelope)}>
                      Editar
                    </button>
                  </div>
                  {isSavingsEnvelope(envelope.name) && <p className="hint">Este cuenta para el % de ahorro.</p>}
                  <p>
                    Meta <Money cents={envelope.monthlyTargetCents} hide={false} /> · al día <Money cents={day} hide={false} /> · a la
                    semana <Money cents={week} hide={false} />
                  </p>
                  {envelope.monthlyTargetCents > 0 ? (
                    <div
                      className="track"
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={pct}
                      aria-label={`${envelope.name}: ${pct}% de la meta`}
                    >
                      <div className="fill" style={{ width: `${pct}%` }} />
                    </div>
                  ) : (
                    <p className="hint">Pon una meta para ver el avance.</p>
                  )}
                  <p>
                    Apartado: <Money cents={assigned} hide={false} />
                    {envelope.monthlyTargetCents > 0 && assigned > envelope.monthlyTargetCents && ' · vas arriba de la meta'}
                  </p>
                  <div className="quick">
                    <button
                      type="button"
                      className="btn btn-ghost"
                      disabled={day <= 0}
                      onClick={() => void books.setEnvelopeAmount(envelope.id, month, assigned + day)}
                    >
                      + día
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      disabled={week <= 0}
                      onClick={() => void books.setEnvelopeAmount(envelope.id, month, assigned + week)}
                    >
                      + semana
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      disabled={envelope.monthlyTargetCents <= 0 || assigned >= envelope.monthlyTargetCents}
                      onClick={() => void books.setEnvelopeAmount(envelope.id, month, envelope.monthlyTargetCents)}
                    >
                      Llenar
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
          <div className="stack tight">
            <button type="button" className="btn btn-primary btn-block" onClick={openNew}>
              Nuevo apartado
            </button>
            <button type="button" className="text-btn" onClick={() => void books.addSuggestedEnvelopes()}>
              Agregar los que faltan de la lista
            </button>
          </div>
        </>
      )}

      {form && (
        <EnvelopeSheet
          form={form}
          month={month}
          onClose={() => setForm(null)}
          onDelete={
            form.id
              ? () => {
                  const envelope = books.envelopes.find((row) => row.id === form.id)
                  if (envelope) setPendingDelete(envelope)
                }
              : undefined
          }
        />
      )}

      {pendingDelete && (
        <Confirm
          title="¿Borrar este apartado?"
          body="También se borra lo que habías apartado en los meses anteriores."
          confirmLabel="Borrar"
          danger
          onClose={() => setPendingDelete(null)}
          onConfirm={() => {
            const id = pendingDelete.id
            setPendingDelete(null)
            setForm(null)
            void books.removeEnvelope(id)
          }}
        />
      )}
    </section>
  )
}

function EnvelopeSheet({
  form,
  month,
  onClose,
  onDelete,
}: {
  form: EnvelopeForm
  month: string
  onClose: () => void
  onDelete?: () => void
}) {
  const books = useBooks()
  const [name, setName] = useState(form.name)
  const [target, setTarget] = useState(form.target)
  const [assigned, setAssigned] = useState(form.assigned)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const monthlyTargetCents = parseMoneyToCents(target, { allowZero: true })
    if (monthlyTargetCents == null) {
      setError('Escribe la meta del mes. Puede ser cero si todavía no la sabes.')
      return
    }
    const assignedCents = form.id ? parseMoneyToCents(assigned, { allowZero: true }) : 0
    if (form.id && assignedCents == null) {
      setError('El apartado de este mes tiene que ser un número. Usa 0 si aún no guardas nada.')
      return
    }
    setSaving(true)
    const ok = await books.saveEnvelopeDraft({ id: form.id, name, monthlyTargetCents })
    if (!ok) {
      setSaving(false)
      return
    }
    if (form.id && assignedCents != null) {
      const amountOk = await books.setEnvelopeAmount(form.id, month, assignedCents)
      setSaving(false)
      if (amountOk) onClose()
      return
    }
    setSaving(false)
    onClose()
  }

  return (
    <Sheet title={form.id ? 'Editar apartado' : 'Nuevo apartado'} onClose={onClose}>
      <form onSubmit={onSubmit}>
        <label>
          Nombre
          <input value={name} maxLength={40} placeholder="Ej. Renta, Ahorro" onChange={(event) => setName(event.target.value)} />
        </label>
        <label>
          Meta del mes
          <input inputMode="decimal" value={target} placeholder="0.00" onChange={(event) => setTarget(event.target.value)} />
        </label>
        {form.id && (
          <label>
            Ya apartado este mes
            <input inputMode="decimal" value={assigned} placeholder="0.00" onChange={(event) => setAssigned(event.target.value)} />
          </label>
        )}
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
              Borrar apartado
            </button>
          )}
        </div>
      </form>
    </Sheet>
  )
}
