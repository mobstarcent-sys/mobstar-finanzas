import {
  breakEvenRevenue,
  buildAlerts,
  cajaBalance,
  fixedCostsCents,
  gananciaOn,
  salesInMonth,
  weightedMargin,
} from '../domain'
import { todayISO } from '../money'
import type { QuickAction } from '../route'
import { useBooks } from '../store'
import { Money } from '../ui'

export function Hoy({ onAction }: { onAction: (action: QuickAction) => void }) {
  const books = useBooks()
  const today = todayISO()
  const wallet = books.settings.activeWallet
  const ganancia = gananciaOn(books.movements, today, wallet)
  const cajas = books.cajas.filter((caja) => caja.wallet === wallet && !caja.archived)
  const alerts = buildAlerts(books, today, wallet)
  const pendings = books.recurringPendings.filter((row) => {
    if (row.status !== 'pendiente') return false
    const template = books.recurringTemplates.find((item) => item.id === row.templateId)
    return template?.wallet === wallet
  })
  const month = today.slice(0, 7)
  const sales = salesInMonth(books.sales, month, wallet)
  const revenue = sales.reduce((sum, sale) => sum + sale.totalCents, 0)
  const margin = weightedMargin(sales)
  const fixed = fixedCostsCents(books.envelopes, wallet)
  const equilibrium = breakEvenRevenue(fixed, margin)
  const goal = books.settings.salesGoalCents ?? equilibrium
  const progress = goal && goal > 0 ? Math.min(100, Math.round((revenue / goal) * 100)) : 0

  return (
    <section className="hoy">
      <article className="kpi kpi-hero">
        <span>Ganancia de hoy</span>
        <Money cents={ganancia} hide={books.settings.hideAmounts} sensitive />
        <small>{wallet === 'negocio' ? 'Negocio' : 'Personal'} · sin contar cuadres ni traspasos</small>
      </article>

      <div className="hoy-actions">
        <button type="button" className="btn btn-primary" onClick={() => onAction('gasto')}>
          Anotar gasto
        </button>
        <button type="button" className="btn btn-primary" onClick={() => onAction('venta')}>
          Anotar venta
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => onAction('cuadre')}>
          Cuadre de caja
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => onAction('compra')}>
          Compra
        </button>
      </div>

      <article className="card">
        <h2>Saldos</h2>
        <ul className="plain-list">
          {cajas.map((caja) => (
            <li key={caja.id} className="category-row">
              <span>{caja.name}</span>
              <Money cents={cajaBalance(caja, books.movements, books.transfers)} hide={false} />
            </li>
          ))}
        </ul>
      </article>

      <article className="card">
        <h2>Meta del mes</h2>
        {goal == null ? (
          <p className="hint">Cuando haya ventas con costo, calculo el punto de equilibrio: gastos fijos ÷ margen promedio. También puedes poner una meta en Vendedor.</p>
        ) : (
          <>
            <p>
              Ventas <Money cents={revenue} hide={books.settings.hideAmounts} sensitive /> de{' '}
              <Money cents={goal} hide={books.settings.hideAmounts} sensitive />
            </p>
            <div className="track" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
              <div className="fill" style={{ width: `${progress}%` }} />
            </div>
            <p className="hint">
              {books.settings.salesGoalCents == null
                ? 'Esa meta es el punto de equilibrio con el margen de este mes.'
                : 'Es la meta de ventas que pusiste.'}{' '}
              Gastos fijos de apartados: <Money cents={fixed} hide={false} />.
            </p>
          </>
        )}
      </article>

      {pendings.length > 0 && (
        <article className="card">
          <h2>Gastos por confirmar</h2>
          <ul className="plain-list">
            {pendings.map((row) => {
              const template = books.recurringTemplates.find((item) => item.id === row.templateId)
              if (!template) return null
              return (
                <li key={row.id}>
                  <strong>{template.concept}</strong>
                  <p>
                    <Money cents={template.amountCents} hide={false} /> · {row.date}
                  </p>
                  <div className="quick">
                    <button type="button" className="btn btn-primary" onClick={() => void books.confirmRecurring(row.id)}>
                      Confirmar
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={() => void books.skipRecurring(row.id)}>
                      Omitir
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        </article>
      )}

      {alerts.length > 0 && (
        <article className="card">
          <h2>Avisos</h2>
          <ul className="plain-list">
            {alerts.map((alert) => (
              <li key={alert.id} className={alert.tone === 'bad' ? 'banner bad' : 'banner warn'}>
                <strong>{alert.title}</strong>
                <p>{alert.detail}</p>
              </li>
            ))}
          </ul>
        </article>
      )}
    </section>
  )
}
