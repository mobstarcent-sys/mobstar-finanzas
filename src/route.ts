export type Route =
  | 'hoy'
  | 'movimientos'
  | 'apartados'
  | 'compras'
  | 'mas'
  | 'resumen'
  | 'deudas'
  | 'vendedor'
  | 'recurrentes'
  | 'ajustes'

export type QuickAction = 'gasto' | 'venta' | 'cuadre' | 'compra'

const ROUTES: Route[] = [
  'hoy',
  'movimientos',
  'apartados',
  'compras',
  'mas',
  'resumen',
  'deudas',
  'vendedor',
  'recurrentes',
  'ajustes',
]

export function parseHash(hash: string): { route: Route; action: QuickAction | null } {
  const raw = hash.replace(/^#\/?/, '').split('?')[0] ?? ''
  if (raw === 'gasto' || raw === 'venta' || raw === 'cuadre' || raw === 'compra') {
    return { route: 'hoy', action: raw }
  }
  if ((ROUTES as string[]).includes(raw)) return { route: raw as Route, action: null }
  return { route: 'hoy', action: null }
}

export function go(route: Route): void {
  const next = `#/${route}`
  if (location.hash === next) window.dispatchEvent(new HashChangeEvent('hashchange'))
  else location.hash = next
}
