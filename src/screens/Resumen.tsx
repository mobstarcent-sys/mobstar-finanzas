import { useMemo, useState } from 'react'
import {
  categoryName,
  colorForKey,
  monthTrend,
  savingsAssignedCents,
  savingsRate,
  summarizeMonth,
} from '../calc'
import { currentMonth, formatMonthLabel, formatMonthShort, formatMXN, formatPercent } from '../money'
import { useBooks } from '../store'
import { EmptyState, Money, MonthBar } from '../ui'

export function Resumen() {
  const books = useBooks()
  const [month, setMonth] = useState(currentMonth)
  const [scope, setScope] = useState<'esta' | 'ambas'>('esta')
  const wallet = scope === 'esta' ? books.settings.activeWallet : null
  const movements = useMemo(
    () => books.movements.filter((movement) => wallet == null || movement.wallet === wallet),
    [books.movements, wallet],
  )
  const envelopes = useMemo(
    () => books.envelopes.filter((envelope) => wallet == null || envelope.wallet === wallet),
    [books.envelopes, wallet],
  )
  const summary = useMemo(() => summarizeMonth(movements, month), [movements, month])
  const trend = useMemo(() => monthTrend(movements, month, 6), [movements, month])
  const saved = savingsAssignedCents(envelopes, books.assignments, month)
  const rate = savingsRate(summary.ingresos, saved)
  const hide = books.settings.hideAmounts
  const empty = summary.ingresos === 0 && summary.gastos === 0
  const top = summary.byCategory.slice(0, 3)
  const showIncome = !hide
  const trendVisible = trend.some((point) => point.gastos > 0 || (showIncome && point.ingresos > 0))
  const scale = Math.max(
    1,
    ...trend.map((point) => (showIncome ? Math.max(point.gastos, point.ingresos) : point.gastos)),
  )

  return (
    <section>
      <div className="segment" role="group" aria-label="Alcance del resumen">
        <button type="button" aria-pressed={scope === 'esta'} onClick={() => setScope('esta')}>
          Esta cartera
        </button>
        <button type="button" aria-pressed={scope === 'ambas'} onClick={() => setScope('ambas')}>
          Las dos
        </button>
      </div>
      <MonthBar month={month} onChange={setMonth} />
      {empty ? (
        <EmptyState
          title={movements.length === 0 ? 'Este mes está en blanco' : `${formatMonthLabel(month)} está en blanco`}
          body="Cuando anotes un ingreso o un gasto, aquí ves cómo va el mes: lo que entró, lo que salió y en qué se fue."
        />
      ) : (
        <>
          <div className="kpis">
            <article className="kpi">
              <span>Ingresos</span>
              <Money cents={summary.ingresos} hide={hide} sensitive />
            </article>
            <article className="kpi">
              <span>Gastos</span>
              <Money cents={summary.gastos} hide={false} />
            </article>
            <article className={`kpi ${!hide && summary.ganancia < 0 ? 'kpi-bad' : ''}`}>
              <span>Ganancia</span>
              <Money cents={summary.ganancia} hide={hide} sensitive />
              {hide && <small>Toca el ojo de arriba para verla.</small>}
              {!hide && summary.ganancia < 0 && <small>Vas en números rojos.</small>}
            </article>
            <article className="kpi">
              <span>% ahorro</span>
              {hide ? (
                <span className="money masked" aria-label="Cifra oculta">
                  ••• %
                </span>
              ) : rate == null ? (
                <strong className="money">—</strong>
              ) : (
                <strong className="money">{formatPercent(rate)}</strong>
              )}
              {saved == null && <small>Crea un apartado con la palabra ahorro.</small>}
              {saved != null && summary.ingresos <= 0 && !hide && <small>Cuando entre un ingreso, se calcula.</small>}
              {saved != null && summary.ingresos > 0 && <small>Lo apartado en ahorro, entre los ingresos.</small>}
            </article>
          </div>

          <article className="card">
            <h2>Gastos por categoría</h2>
            {summary.byCategory.length === 0 ? (
              <p className="hint">Sin gastos este mes. Cuando anotes uno, vas a ver en qué se fue.</p>
            ) : (
              <ul className="bars">
                {summary.byCategory.map((row) => (
                  <li key={row.categoryId}>
                    <div className="bar-label">
                      <span>{categoryName(books.categories, row.categoryId)}</span>
                      <Money cents={row.cents} hide={false} />
                    </div>
                    <div className="track">
                      <div
                        className="fill"
                        style={{
                          width: `${(row.cents / (summary.byCategory[0]?.cents || 1)) * 100}%`,
                          background: colorForKey(row.categoryId),
                        }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </article>

          <article className="card">
            <h2>Tendencia de 6 meses</h2>
            <p className="hint">
              De {formatMonthLabel(trend[0]?.month ?? month)} a {formatMonthLabel(month)}.
              {showIncome
                ? ' Ingresos y gastos de cada mes.'
                : ' Los ingresos están ocultos. Toca el ojo para verlos en la tendencia.'}
            </p>
            {trendVisible ? (
              <>
                <TrendChart points={trend} showIncome={showIncome} />
                <p className="legend">
                  <span>
                    <i className="swatch gastos" /> Gastos
                  </span>
                  {showIncome && (
                    <span>
                      <i className="swatch ingresos" /> Ingresos
                    </span>
                  )}
                </p>
                <p className="hint">Escala hasta {formatMXN(scale)}.</p>
                <ul className="sr-only">
                  {trend.map((point) => (
                    <li key={point.month}>
                      {formatMonthLabel(point.month)}: gastos {formatMXN(point.gastos)}
                      {showIncome ? `, ingresos ${formatMXN(point.ingresos)}` : ', ingresos ocultos'}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="hint">Cuando tengas gastos en estos meses, aquí se ve la tendencia.</p>
            )}
          </article>

          {top.length > 0 && (
            <article className="card">
              <h2>En qué se fue más</h2>
              <ol className="rank">
                {top.map((row, index) => (
                  <li key={row.categoryId}>
                    <span>
                      {index + 1}. {categoryName(books.categories, row.categoryId)}
                    </span>
                    <span>
                      <Money cents={row.cents} hide={false} />
                      {summary.gastos > 0 && ` · ${formatPercent(row.cents / summary.gastos)}`}
                    </span>
                  </li>
                ))}
              </ol>
            </article>
          )}
        </>
      )}
    </section>
  )
}

function TrendChart({
  points,
  showIncome,
}: {
  points: { month: string; ingresos: number; gastos: number }[]
  showIncome: boolean
}) {
  const width = 320
  const height = 168
  const padBottom = 24
  const padTop = 8
  const inner = height - padBottom - padTop
  const max = Math.max(1, ...points.map((point) => (showIncome ? Math.max(point.gastos, point.ingresos) : point.gastos)))
  const slot = width / points.length
  const bar = showIncome ? slot * 0.28 : slot * 0.42

  return (
    <svg className="chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Tendencia de ingresos y gastos">
      {points.map((point, index) => {
        const gastosH = (point.gastos / max) * inner
        const ingresosH = (point.ingresos / max) * inner
        const pair = showIncome ? bar * 2 + 4 : bar
        const origin = index * slot + (slot - pair) / 2
        const base = height - padBottom
        return (
          <g key={point.month}>
            <rect
              x={origin}
              y={base - gastosH}
              width={bar}
              height={point.gastos > 0 ? Math.max(gastosH, 2) : 0}
              rx="3"
              fill="#1F8A5B"
            />
            {showIncome && (
              <rect
                x={origin + bar + 4}
                y={base - ingresosH}
                width={bar}
                height={point.ingresos > 0 ? Math.max(ingresosH, 2) : 0}
                rx="3"
                fill="#2BB3C0"
              />
            )}
            <text x={index * slot + slot / 2} y={height - 6} textAnchor="middle" fontSize="11">
              {formatMonthShort(point.month)}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
