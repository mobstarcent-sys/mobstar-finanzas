import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

function normalizeBase(input: string | undefined): string {
  const value = input?.trim() || '/'
  if (value === '/') return '/'
  const withSlash = value.startsWith('/') ? value : `/${value}`
  return withSlash.endsWith('/') ? withSlash : `${withSlash}/`
}

const base = normalizeBase(process.env.VITE_BASE)

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png', 'icons/*.png'],
      manifest: {
        name: 'Mobstar Finanzas',
        short_name: 'Mobstar',
        description: 'Ingresos, gastos, apartados y márgenes. Los datos se quedan en este dispositivo.',
        lang: 'es-MX',
        dir: 'ltr',
        id: base,
        start_url: base,
        scope: base,
        display: 'standalone',
        background_color: '#F4F7F5',
        theme_color: '#1F8A5B',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Anotar gasto', short_name: 'Gasto', url: `${base}#/gasto`, description: 'Anota un gasto de hoy', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
          { name: 'Anotar venta', short_name: 'Venta', url: `${base}#/venta`, description: 'Registra una venta y baja el inventario', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
          { name: 'Cuadre de caja', short_name: 'Cuadre', url: `${base}#/cuadre`, description: 'Compara el efectivo contado', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
          { name: 'Compra', short_name: 'Compra', url: `${base}#/compra`, description: 'Anota mercancía nueva', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        navigateFallback: 'index.html',
        runtimeCaching: [],
        clientsClaim: true,
        skipWaiting: true,
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
