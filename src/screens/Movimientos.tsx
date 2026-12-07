import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import {
  activeCategories,
  categoryName,
  filterMovements,
  groupByDate,
  pickCategory,
} from '../calc'
import { IconPlus, IconTrash } from '../icons'
import { METHOD_LABEL, PAYMENT_METHODS, TYPE_LABEL } from '../labels'
import { currentMonth, formatDayLabel, isISODate, parseMoneyToCents, todayISO } from '../money'
import type { Movement, MovementType, PaymentMethod } from '../types'
import { useBooks, type MovementDraft } from '../store'
import { Confirm, EmptyState, Money, MonthBar, Sheet } from '../ui'

interface FormState {
  id?: string
  type: MovementType
  amount: string
  categoryId: string
  concept: string
  date: string
  method: PaymentMethod
  note: string
  showNote: boolean
}

export function Movimientos() {
  const books = useBooks()
  const [month, setMonth] = useState(currentMonth)
  const [allMonths, setAllMonths] = useState(false)
  const [categoryId, setCategoryId] = useState('')
  const [text, setText] = useState('')
  const [form, setForm] = useState<FormState | null>(null)
  const [pendingDelete, setPendingDelete] = useState<Movement | null>(null)

  const filtered = useMemo(
    () =>
      filterMovements(books.movements, books.categories, {
        month: allMonths ? null : month,
        categoryId: categoryId || null,
        text,
        wallet: books.settings.activeWallet,
      }),
    [books.movements, books.categories, books.settings.activeWallet, allMonths, month, categoryId, text],
  )
  const groups = groupByDate(filtered)
  const ever = books.movements.some((movement) => movement.wallet === books.settings.activeWallet)

  function openNew() {
    const type = books.settings.lastType
    setForm({
      type,
      amount: '',
      categoryId: pickCategory(books.categories, type, books.settings.lastCategoryByType[type]),
      concept: '',
      date: todayISO(),
      method: books.settings.lastMethod,
      note: '',
      showNote: false,
    })
  }

  function openEdit(movement: Movement) {
    setForm({
      id: movement.id,
      type: movement.type,
      amount: (movement.amountCents / 100).toFixed(2),
      categoryId: movement.categoryId,
      concept: movement.concept,
      date: movement.date,
      method: movement.method,
      note: movement.note,
      showNote: movement.note.length > 0,
    })
  }

  return (
    <section>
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
          <span className="sr-only">Categoría</span>
          <select value={categoryId} onChange={(event) => setCategoryId(event.target.value)} aria-label="Filtrar por categoría">
            <option value="">Todas las categorías</option>
            <optgroup label="Gastos">
              {books.categories
                .filter((category) => category.type === 'gasto')
                .map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                    {category.archived ? ' (oculta)' : ''}
                  </option>
                ))}
            </optgroup>
            <optgroup label="Ingresos">
              {books.categories
                .filter((category) => category.type === 'ingreso')
                .map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                    {category.archived ? ' (oculta)' : ''}
                  </option>
                ))}
            </optgroup>
          </select>
        </label>
        <label>
          <span className="sr-only">Buscar</span>
          <input
            type="search"
            placeholder="Buscar concepto o nota"
            value={text}
            onChange={(event) => setText(event.target.value)}
            aria-label="Buscar concepto o nota"
          />
        </label>
      </div>

      {!ever && (
        <EmptyState
          title="Aquí vas a ver cada peso"
          body="Toca el botón verde. La fecha de hoy y tu última categoría ya vienen puestas. En un momentito queda anotado."
        />
      )}

      {ever && filtered.length === 0 && (
        <EmptyState title="Nada con ese filtro" body="Prueba otro mes, otra categoría, o borra la búsqueda." />
      )}

      {groups.map((group) => (
        <div key={group.date}>
          <h2 className="day">{formatDayLabel(group.date)}</h2>
          <ul className="entries">
            {group.items.map((movement) => (
              <li key={movement.id} className="entry">
                <button type="button" className="entry-main" onClick={() => openEdit(movement)}>
                  <span>
                    <strong>{categoryName(books.categories, movement.categoryId)}</strong>
                    <small>
                      {movement.concept || TYPE_LABEL[movement.type]} · {METHOD_LABEL[movement.method]}
                    </small>
                    {movement.note && <small>{movement.note}</small>}
                  </span>
                  <Money
                    cents={movement.amountCents}
                    hide={books.settings.hideAmounts}
                    sensitive={movement.type === 'ingreso'}
                    className={movement.type === 'ingreso' ? 'amount-in' : ''}
                  />
                </button>
                <button
                  type="button"
                  className="icon-btn danger"
                  aria-label={`Borrar ${movement.concept || categoryName(books.categories, movement.categoryId)}`}
                  onClick={() => setPendingDelete(movement)}
                >
                  <IconTrash />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}

      <div className="spacer-add" />
      {!form && (
        <div className="add-bar">
          <button type="button" className="btn btn-primary btn-block" data-testid="add-movement" onClick={openNew}>
            <IconPlus /> Anotar movimiento
          </button>
        </div>
      )}

      {form && (
        <MovementSheet
          form={form}
          setForm={setForm}
          onClose={() => setForm(null)}
          onDelete={form.id ? () => setPendingDelete(books.movements.find((row) => row.id === form.id) ?? null) : undefined}
        />
      )}

      {pendingDelete && (
        <Confirm
          title="¿Borrar este movimiento?"
          body="Se quita de este aparato. No se puede deshacer."
          confirmLabel="Borrar"
          danger
          onClose={() => setPendingDelete(null)}
          onConfirm={() => {
            const id = pendingDelete.id
            setPendingDelete(null)
            setForm(null)
            void books.removeMovement(id)
          }}
        />
      )}
    </section>
  )
}

function MovementSheet({
  form,
  setForm,
  onClose,
  onDelete,
}: {
  form: FormState
  setForm: (form: FormState) => void
  onClose: () => void
  onDelete?: () => void
}) {
  const books = useBooks()
  const amountRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const options = activeCategories(books.categories, form.type)
  const ordered = [...options].sort((a, b) => (a.id === form.categoryId ? -1 : b.id === form.categoryId ? 1 : 0))

  useEffect(() => {
    amountRef.current?.focus({ preventScroll: true })
    const sheet = amountRef.current?.closest('.sheet')
    if (sheet instanceof HTMLElement) sheet.scrollTop = 0
  }, [])

  function setType(type: MovementType) {
    setForm({
      ...form,
      type,
      categoryId: pickCategory(books.categories, type, books.settings.lastCategoryByType[type]),
    })
    setError(null)
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const amountCents = parseMoneyToCents(form.amount)
    if (amountCents == null) {
      setError('Escribe un monto mayor a cero.')
      amountRef.current?.focus()
      return
    }
    if (!form.categoryId) {
      setError('Elige una categoría. Si las ocultaste, actívalas en Ajustes.')
      return
    }
    if (!isISODate(form.date)) {
      setError('Esa fecha no es válida.')
      return
    }
    const draft: MovementDraft = {
      id: form.id,
      date: form.date,
      type: form.type,
      categoryId: form.categoryId,
      concept: form.concept,
      amountCents,
      method: form.method,
      note: form.note,
    }
    setSaving(true)
    const ok = await books.saveMovement(draft)
    setSaving(false)
    if (ok) onClose()
  }

  return (
    <Sheet title={form.id ? 'Editar movimiento' : 'Anotar movimiento'} onClose={onClose}>
      <form onSubmit={onSubmit}>
        <div className="segment" role="group" aria-label="Tipo">
          <button type="button" aria-pressed={form.type === 'gasto'} onClick={() => setType('gasto')}>
            Gasto
          </button>
          <button type="button" aria-pressed={form.type === 'ingreso'} onClick={() => setType('ingreso')}>
            Ingreso
          </button>
        </div>
        <label className="amount-field">
          <span>¿Cuánto?</span>
          <input
            ref={amountRef}
            inputMode="decimal"
            autoComplete="off"
            enterKeyHint="done"
            placeholder="0.00"
            value={form.amount}
            aria-invalid={error?.includes('monto') ?? false}
            onChange={(event) => {
              setForm({ ...form, amount: event.target.value })
              setError(null)
            }}
          />
        </label>
        <fieldset className="plain">
          <legend>¿En qué?</legend>
          {ordered.length === 0 ? (
            <p className="hint">No hay categorías activas de este tipo. Activa una en Ajustes.</p>
          ) : (
            <div className="chips scroll">
              {ordered.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  className={category.id === form.categoryId ? 'chip on' : 'chip'}
                  aria-pressed={category.id === form.categoryId}
                  onClick={() => setForm({ ...form, categoryId: category.id })}
                >
                  {category.name}
                </button>
              ))}
            </div>
          )}
        </fieldset>
        <label>
          Concepto <span className="optional">opcional</span>
          <input
            value={form.concept}
            maxLength={120}
            placeholder={form.type === 'ingreso' ? 'Ej. iPhone 13, lote de fundas' : 'Ej. pago de luz, tacos, fundas'}
            onChange={(event) => setForm({ ...form, concept: event.target.value })}
          />
        </label>
        <div className="split">
          <label>
            Fecha
            <input type="date" value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} />
          </label>
          <div>
            <span className="label">Método</span>
            <div className="segment compact" role="group" aria-label="Método de pago">
              {PAYMENT_METHODS.map((method) => (
                <button
                  key={method}
                  type="button"
                  aria-pressed={form.method === method}
                  onClick={() => setForm({ ...form, method })}
                >
                  {METHOD_LABEL[method]}
                </button>
              ))}
            </div>
          </div>
        </div>
        {form.showNote ? (
          <label>
            Nota <span className="optional">opcional</span>
            <textarea
              rows={2}
              maxLength={500}
              value={form.note}
              onChange={(event) => setForm({ ...form, note: event.target.value })}
            />
          </label>
        ) : (
          <button type="button" className="text-btn" onClick={() => setForm({ ...form, showNote: true })}>
            Agregar nota
          </button>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="sheet-actions">
          <button type="submit" className="btn btn-primary btn-block" disabled={saving} data-testid="save-movement">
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
