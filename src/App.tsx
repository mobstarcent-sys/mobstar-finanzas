import { useEffect, useState } from 'react'
import { IconBag, IconEnvelope, IconEye, IconEyeOff, IconGear, IconHome, IconList, IconMore, IconPlus } from './icons'
import { go, parseHash, type QuickAction, type Route } from './route'
import { Acciones } from './screens/Acciones'
import { Ajustes } from './screens/Ajustes'
import { Apartados } from './screens/Apartados'
import { Compras } from './screens/Compras'
import { Deudas } from './screens/Deudas'
import { Hoy } from './screens/Hoy'
import { Mas, Recurrentes } from './screens/Mas'
import { Movimientos } from './screens/Movimientos'
import { PinLock } from './screens/PinLock'
import { Resumen } from './screens/Resumen'
import { Vendedor } from './screens/Vendedor'
import { useStore } from './store'
import type { ThemePreference, WalletId } from './types'
import { Sheet, Toast } from './ui'

const TITLES: Record<Route, string> = {
  hoy: 'Hoy',
  movimientos: 'Movimientos',
  apartados: 'Apartados',
  compras: 'Inventario',
  mas: 'Más',
  resumen: 'Resumen',
  deudas: 'Deudas',
  vendedor: 'Vendedor',
  recurrentes: 'Recurrentes',
  ajustes: 'Ajustes',
}

const TABS: { route: Route; label: string; icon: typeof IconList; current: (route: Route) => boolean }[] = [
  { route: 'hoy', label: 'Hoy', icon: IconHome, current: (route) => route === 'hoy' },
  { route: 'movimientos', label: 'Movimientos', icon: IconList, current: (route) => route === 'movimientos' },
  { route: 'apartados', label: 'Apartados', icon: IconEnvelope, current: (route) => route === 'apartados' },
  { route: 'compras', label: 'Inventario', icon: IconBag, current: (route) => route === 'compras' },
  {
    route: 'mas',
    label: 'Más',
    icon: IconMore,
    current: (route) => ['mas', 'resumen', 'deudas', 'vendedor', 'recurrentes', 'ajustes'].includes(route),
  },
]

function useRoute(): { route: Route; action: QuickAction | null } {
  const [value, setValue] = useState(() => parseHash(window.location.hash))
  useEffect(() => {
    const onChange = () => setValue(parseHash(window.location.hash))
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return value
}

function useTheme(theme: ThemePreference | undefined) {
  useEffect(() => {
    if (!theme) return
    const root = document.documentElement
    const apply = () => {
      const dark =
        theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
      root.dataset.theme = dark ? 'dark' : 'light'
      root.style.colorScheme = dark ? 'dark' : 'light'
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#101714' : '#F4F7F5')
    }
    apply()
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [theme])
}

function OfflineNote() {
  const [offline, setOffline] = useState(() => !navigator.onLine)
  useEffect(() => {
    const on = () => setOffline(true)
    const off = () => setOffline(false)
    window.addEventListener('offline', on)
    window.addEventListener('online', off)
    return () => {
      window.removeEventListener('offline', on)
      window.removeEventListener('online', off)
    }
  }, [])
  if (!offline) return null
  return <p className="offline-note">Sin conexión. Puedes seguir anotando: todo se queda en este aparato.</p>
}

export function App() {
  const store = useStore()
  const { route, action } = useRoute()
  const [quick, setQuick] = useState<QuickAction | null>(null)
  const [menu, setMenu] = useState(false)
  useTheme(store.data?.settings.theme)

  useEffect(() => {
    if (!action) return
    setQuick(action)
    if (window.location.hash !== '#/hoy') window.location.hash = '#/hoy'
  }, [action])

  useEffect(() => {
    if (!store.data) return
    document.title = `${TITLES[route]} · Mobstar Finanzas`
  }, [route, store.data])

  if (store.error) {
    return (
      <main className="splash">
        <h1>No pude abrir tus datos</h1>
        <p>{store.error}</p>
        <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
          Reintentar
        </button>
      </main>
    )
  }

  if (!store.data) {
    return (
      <main className="splash">
        <div className="brand-mark lg" aria-hidden="true">
          M
        </div>
        <p>Cargando tu información…</p>
      </main>
    )
  }

  if (store.data.settings.pinHash && !store.unlocked) return <PinLock />

  const hide = store.data.settings.hideAmounts

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            M
          </div>
          <div>
            <p className="brand-name">Mobstar</p>
            <h1>{TITLES[route]}</h1>
          </div>
        </div>
        {store.data && (
          <div className="segment wallet-switch" role="group" aria-label="Cartera">
            {(['negocio', 'personal'] as WalletId[]).map((wallet) => (
              <button
                key={wallet}
                type="button"
                aria-pressed={store.data?.settings.activeWallet === wallet}
                onClick={() => store.setWallet(wallet)}
              >
                {wallet === 'negocio' ? 'Negocio' : 'Personal'}
              </button>
            ))}
          </div>
        )}
        <div className="top-actions">
          <button
            type="button"
            className="icon-btn"
            aria-pressed={!hide}
            aria-label={hide ? 'Mostrar ingresos y ganancia' : 'Ocultar ingresos y ganancia'}
            data-testid="eye-toggle"
            onClick={() => store.toggleHide()}
          >
            {hide ? <IconEyeOff /> : <IconEye />}
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label="Ajustes"
            aria-current={route === 'ajustes' ? 'page' : undefined}
            onClick={() => go('ajustes')}
          >
            <IconGear />
          </button>
        </div>
      </header>
      <main className="main">
        <OfflineNote />
        {route === 'hoy' && <Hoy onAction={setQuick} />}
        {route === 'movimientos' && <Movimientos />}
        {route === 'apartados' && <Apartados />}
        {route === 'compras' && <Compras />}
        {route === 'mas' && <Mas />}
        {route === 'resumen' && <Resumen />}
        {route === 'deudas' && <Deudas />}
        {route === 'vendedor' && <Vendedor />}
        {route === 'recurrentes' && <Recurrentes />}
        {route === 'ajustes' && <Ajustes />}
      </main>
      {quick && <Acciones action={quick} onClose={() => setQuick(null)} />}
      {menu && (
        <Sheet title="¿Qué anotamos?" onClose={() => setMenu(false)}>
          <div className="stack">
            <button type="button" className="btn btn-primary btn-block" onClick={() => { setMenu(false); setQuick('gasto') }}>
              Anotar gasto
            </button>
            <button type="button" className="btn btn-primary btn-block" onClick={() => { setMenu(false); setQuick('venta') }}>
              Anotar venta
            </button>
            <button type="button" className="btn btn-ghost btn-block" onClick={() => { setMenu(false); setQuick('cuadre') }}>
              Cuadre de caja
            </button>
            <button type="button" className="btn btn-ghost btn-block" onClick={() => { setMenu(false); setQuick('compra') }}>
              Compra
            </button>
          </div>
        </Sheet>
      )}
      {!quick && !menu && (
        <button type="button" className="fab" aria-label="Acciones rápidas" onClick={() => setMenu(true)}>
          <IconPlus />
        </button>
      )}
      <nav className="tabbar" aria-label="Secciones">
        {TABS.map((tab) => {
          const Icon = tab.icon
          return (
            <button
              key={tab.route}
              type="button"
              aria-current={tab.current(route) ? 'page' : undefined}
              aria-label={tab.route === 'compras' ? 'Inventario y compras' : tab.label}
              onClick={() => go(tab.route)}
            >
              <Icon />
              <span>{tab.label}</span>
            </button>
          )
        })}
      </nav>
      <Toast message={store.toast} />
    </div>
  )
}
