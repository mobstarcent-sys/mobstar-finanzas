import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { currentMonth, formatMonthLabel, formatMXN, HIDDEN_MONEY, shiftMonth } from './money'

let scrollLocks = 0

function lockScroll(): () => void {
  scrollLocks += 1
  document.documentElement.classList.add('scroll-lock')
  return () => {
    scrollLocks = Math.max(0, scrollLocks - 1)
    if (scrollLocks === 0) document.documentElement.classList.remove('scroll-lock')
  }
}

export function Money({
  cents,
  hide,
  sensitive = false,
  className = '',
}: {
  cents: number
  hide: boolean
  sensitive?: boolean
  className?: string
}) {
  if (sensitive && hide) {
    return (
      <span className={`money masked ${className}`.trim()} aria-label="Cifra oculta">
        {HIDDEN_MONEY}
      </span>
    )
  }
  return <span className={`money ${cents < 0 ? 'negative' : ''} ${className}`.trim()}>{formatMXN(cents)}</span>
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const titleId = useId()
  const closeRef = useRef(onClose)
  closeRef.current = onClose

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeRef.current()
    }
    document.addEventListener('keydown', onKey)
    const unlock = lockScroll()
    return () => {
      document.removeEventListener('keydown', onKey)
      unlock()
    }
  }, [])

  return createPortal(
    <div className="backdrop">
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="grabber" aria-hidden="true" />
        <div className="sheet-head">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar">
            ×
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}

export function Confirm({
  title,
  body,
  confirmLabel,
  danger = false,
  onConfirm,
  onClose,
}: {
  title: string
  body: string
  confirmLabel: string
  danger?: boolean
  onConfirm: () => void
  onClose: () => void
}) {
  return (
    <Sheet title={title} onClose={onClose}>
      <p>{body}</p>
      <div className="row-actions">
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          Cancelar
        </button>
        <button type="button" className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </Sheet>
  )
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <section className="empty">
      <div className="empty-mark" aria-hidden="true">
        M
      </div>
      <h2>{title}</h2>
      <p>{body}</p>
      {action}
    </section>
  )
}

export function MonthBar({ month, onChange }: { month: string; onChange: (month: string) => void }) {
  return (
    <div className="monthbar">
      <button type="button" className="icon-btn" aria-label="Mes anterior" onClick={() => onChange(shiftMonth(month, -1))}>
        ‹
      </button>
      <label className="month-jump">
        <span aria-hidden="true">{formatMonthLabel(month)}</span>
        <input
          type="month"
          aria-label={`Mes: ${formatMonthLabel(month)}. Elegir otro`}
          value={month}
          onChange={(event) => {
            if (event.target.value) onChange(event.target.value)
          }}
        />
      </label>
      <button type="button" className="icon-btn" aria-label="Mes siguiente" onClick={() => onChange(shiftMonth(month, 1))}>
        ›
      </button>
    </div>
  )
}

export function currentMonthValue(): string {
  return currentMonth()
}

export function PinPad({
  value,
  expected,
  disabled,
  onDigit,
  onBackspace,
}: {
  value: string
  expected: number
  disabled?: boolean
  onDigit: (digit: string) => void
  onBackspace: () => void
}) {
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del']
  return (
    <div>
      <div className="dots" aria-hidden="true">
        {Array.from({ length: expected }, (_, index) => (
          <span key={index} className={index < value.length ? 'on' : ''} />
        ))}
      </div>
      <div className="pinpad">
        {keys.map((key) => {
          if (!key) return <span key="gap" />
          if (key === 'del') {
            return (
              <button key="del" type="button" aria-label="Borrar" disabled={disabled} onClick={onBackspace}>
                ⌫
              </button>
            )
          }
          return (
            <button key={key} type="button" disabled={disabled} onClick={() => onDigit(key)}>
              {key}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function Toast({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <div className="toast" role="status" aria-live="polite">
      {message}
    </div>
  )
}
