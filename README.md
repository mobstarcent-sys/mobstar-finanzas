# Mobstar Finanzas

App para anotar ingresos, gastos, apartados y márgenes de mercancía. Pensada para el iPhone y el iPad de Mobstar, en Guadalajara. La interfaz está en español (México) y los montos son en pesos (MXN).

Los datos se quedan en el aparato. No hay cuenta, servidor ni analítica.

## Correr en local

Hace falta Node.js 20 o más nuevo.

```bash
npm install
npm test
npm run dev
```

Abre http://localhost:5173 . La primera pantalla es Hoy: la ganancia del día, el saldo de cada caja y cuatro botones grandes. El botón + abre las mismas acciones en cualquier pantalla.

El modo `dev` no registra el service worker. Para probar la app instalable y sin internet:

```bash
npm run build
npm run preview
```

Eso sirve `dist/` en http://localhost:4173 . En el navegador, recarga una vez para que el service worker tome el control y luego prueba en modo avión: la app sigue abriendo.

## Qué guarda y qué no

- Movimientos, categorías, apartados, compras y preferencias viven en IndexedDB, en este navegador.
- El tema también se copia en `localStorage` solo para no parpadear al abrir.
- El NIP se guarda con PBKDF2-SHA-256 (120,000 rondas) y una sal. No se puede leer de vuelta.
- El respaldo JSON no incluye el NIP. Si lo olvidas, no hay forma de quitarlo.
- Ingresos y ganancia inician ocultos. El ojo de arriba los muestra.

## Lo que el dueño todavía define

- Si el sueldo base de $1,500 es por semana o por quincena. La app arranca en quincenal y se cambia en Vendedor.
- El monto o porcentaje de comisión por categoría. No hay comisión hasta que se captura.
- La meta de ventas del mes, si quiere una además del punto de equilibrio.

## Sincronizar (apagado)

El respaldo JSON sigue siendo la forma simple de pasar datos. La sincronización es opcional y no hace nada si no configuras Supabase.

1. En el proyecto de Supabase corre `supabase/migrations/20261207120000_mobstar_sync.sql`.
2. Compila con `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`. No uses la llave `service_role`.
3. En Ajustes, escribe una frase de al menos 8 caracteres y toca **Subir respaldo cifrado**.
4. En el otro aparato, la misma frase y **Bajar y combinar**.

El aparato cifra con AES-GCM y una llave sacada de la frase (PBKDF2). El servidor solo guarda el texto cifrado. Quien tenga la llave anónima puede descargar ese cifrado, no leerlo. La frase no se guarda.

## Pasar datos del iPhone al iPad

1. En Ajustes, toca **Compartir respaldo JSON**.
2. Envíalo por AirDrop o guárdalo en Archivos.
3. En el otro aparato, Ajustes → **Importar respaldo JSON**.
4. Elige **Combinar** o **Reemplazar todo**.

Los CSV de movimientos, compras y apartados sirven para Excel o Numbers. No sustituyen al JSON.

## Instalar

En el iPhone o iPad, ábrela en Safari → Compartir → **Agregar a pantalla de inicio**. Hace falta HTTPS. En la computadora, Chrome y Edge muestran el botón de instalar cuando el sitio está publicado.

## Sitio público

La app publicada está en https://mobstarcent-sys.github.io/mobstar-finanzas/ . El workflow de GitHub Actions compila con `VITE_BASE=/mobstar-finanzas/` y sube `dist/` a GitHub Pages. No manda variables de Supabase, así que la sincronización sigue apagada.

## Publicar en un URL público

Es un sitio estático. No hay variables secretas ni base de datos.

1. `npm run build`
2. Publica la carpeta `dist/` en cualquier host con HTTPS: Cloudflare Pages, Netlify, GitHub Pages o un bucket.
3. Comando de build: `npm run build`. Directorio de salida: `dist`.
4. Las pantallas usan el hash (`#/movimientos`, `#/apartados`, `#/compras`, `#/resumen`, `#/ajustes`), así que no hace falta reescribir rutas.
5. Si el sitio no vive en la raíz del dominio, compila con la ruta base, incluyendo la diagonal final:

```bash
VITE_BASE=/mobstar-finanzas/ npm run build
```

El service worker solo cachea los archivos de la propia app. En ejecución no pide nada a terceros.

## Pruebas

```bash
npm test
npm run typecheck
```

Cubren montos, márgenes (20% iPhone, 50% accesorios), apartados, el respaldo JSON de ida y vuelta, el CSV y el NIP.
