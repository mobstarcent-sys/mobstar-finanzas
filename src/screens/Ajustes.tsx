import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { parseBackup, type BackupV1 } from '../backup'
import { useInstallPrompt } from '../install'
import { decryptJson, downloadCiphertext, encryptJson, syncConfig, uploadCiphertext } from '../sync'
import { parseMoneyToCents, todayISO } from '../money'
import { shareOrDownload } from '../share'
import { useBooks } from '../store'
import type { MovementType, ThemePreference } from '../types'
import { Confirm, PinPad, Sheet } from '../ui'

const THEMES: { id: ThemePreference; label: string }[] = [
  { id: 'light', label: 'Claro' },
  { id: 'dark', label: 'Oscuro' },
  { id: 'system', label: 'Como el teléfono' },
]

export function Ajustes() {
  const books = useBooks()
  const install = useInstallPrompt()
  const fileRef = useRef<HTMLInputElement>(null)
  const [pinMode, setPinMode] = useState<'create' | 'change' | 'remove' | null>(null)
  const [pending, setPending] = useState<{ text: string; backup: BackupV1; skipped: number } | null>(null)
  const [importError, setImportError] = useState<string | null>(null)
  const [replaceAsk, setReplaceAsk] = useState(false)

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (file.size > 8_000_000) {
      setImportError('Ese archivo está muy grande.')
      return
    }
    const text = await file.text()
    try {
      const plan = parseBackup(text)
      setImportError(null)
      setPending({ text, backup: plan.backup, skipped: plan.skipped })
    } catch (error) {
      setPending(null)
      setImportError(error instanceof Error ? error.message : 'No pude leer ese archivo.')
    }
  }

  async function send(kind: 'json' | 'movimientos' | 'compras' | 'apartados') {
    const stamp = todayISO()
    const file =
      kind === 'json'
        ? { name: `mobstar-finanzas-${stamp}.json`, body: books.backupJson(), mime: 'application/json' }
        : {
            name: `mobstar-${kind}-${stamp.slice(0, 7)}.csv`,
            body: books.backupCsv(kind),
            mime: 'text/csv;charset=utf-8',
          }
    await shareOrDownload(file.name, file.body, file.mime)
  }

  return (
    <section className="settings">
      <article className="card">
        <h2>Apariencia</h2>
        <div className="segment" role="radiogroup" aria-label="Tema">
          {THEMES.map((theme) => (
            <button
              key={theme.id}
              type="button"
              role="radio"
              aria-checked={books.settings.theme === theme.id}
              onClick={() => books.setTheme(theme.id)}
            >
              {theme.label}
            </button>
          ))}
        </div>
      </article>

      <article className="card">
        <h2>Privacidad</h2>
        <p className="hint">Los ingresos y la ganancia inician ocultos. El ojo de arriba hace lo mismo.</p>
        <button
          type="button"
          className={books.settings.hideAmounts ? 'chip on' : 'chip'}
          aria-pressed={books.settings.hideAmounts}
          onClick={() => books.toggleHide()}
        >
          {books.settings.hideAmounts ? 'Cifras ocultas' : 'Cifras visibles'}
        </button>
      </article>

      <article className="card">
        <h2>NIP</h2>
        {books.settings.pinHash ? (
          <div className="stack">
            <button type="button" className="btn btn-ghost btn-block" onClick={() => setPinMode('change')}>
              Cambiar NIP
            </button>
            <button type="button" className="btn btn-ghost btn-block" onClick={() => setPinMode('remove')}>
              Quitar NIP
            </button>
            <button type="button" className="btn btn-primary btn-block" onClick={() => books.lock()}>
              Bloquear ahora
            </button>
          </div>
        ) : (
          <>
            <p className="hint">Un NIP de 4 a 6 números al abrir la app. Se guarda cifrado en este aparato, no en un servidor.</p>
            <button type="button" className="btn btn-primary btn-block" onClick={() => setPinMode('create')}>
              Activar NIP
            </button>
          </>
        )}
      </article>

      <CategoryEditor />

      <article className="card">
        <h2>Respaldo</h2>
        <p className="hint">
          Para pasar tus datos al iPad: comparte el JSON y, en el otro aparato, impórtalo. El NIP no viaja en el archivo. El CSV abre en
          Excel o Numbers.
        </p>
        <div className="stack">
          <button type="button" className="btn btn-primary btn-block" onClick={() => void send('json')}>
            Compartir respaldo JSON
          </button>
          <button type="button" className="btn btn-ghost btn-block" onClick={() => void send('movimientos')}>
            CSV de movimientos
          </button>
          <button type="button" className="btn btn-ghost btn-block" onClick={() => void send('compras')}>
            CSV de compras
          </button>
          <button type="button" className="btn btn-ghost btn-block" onClick={() => void send('apartados')}>
            CSV de apartados
          </button>
          <button type="button" className="btn btn-ghost btn-block" onClick={() => fileRef.current?.click()}>
            Importar respaldo JSON
          </button>
          <input ref={fileRef} className="sr-only" type="file" accept="application/json,.json" onChange={(event) => void onFile(event)} />
        </div>
        {importError && (
          <p className="form-error" role="alert">
            {importError}
          </p>
        )}
      </article>

      <article className="card" id="instalar">
        <h2>Instalar en el iPhone o iPad</h2>
        {install.standalone ? (
          <p>Ya la abriste desde tu pantalla de inicio. Funciona sin internet.</p>
        ) : (
          <ol className="steps">
            <li>Ábrela en Safari.</li>
            <li>Toca Compartir.</li>
            <li>Elige Agregar a pantalla de inicio.</li>
            <li>Ábrela desde el ícono de Mobstar.</li>
          </ol>
        )}
        {install.canInstall && (
          <button type="button" className="btn btn-primary btn-block" onClick={() => void install.install()}>
            Instalar aplicación
          </button>
        )}
      </article>

      <SyncSection />
      <CajasSection />

      <article className="card about">
        <h2>Todo se queda aquí</h2>
        <p>
          No hay cuenta, ni servidor, ni analítica. Los movimientos, apartados y compras viven en este aparato. Montos en pesos mexicanos
          (MXN).
        </p>
        <p className="hint">Mobstar Finanzas 2 · Guadalajara</p>
      </article>

      {pinMode && <PinFlow mode={pinMode} onClose={() => setPinMode(null)} />}

      {pending && !replaceAsk && (
        <Sheet title="Traer respaldo" onClose={() => setPending(null)}>
          <p>
            {pending.backup.movements.length} movimientos, {pending.backup.envelopes.length} apartados,{' '}
            {pending.backup.purchases.length} compras y {pending.backup.categories.length} categorías.
          </p>
          {pending.skipped > 0 && <p className="hint">Se van a ignorar {pending.skipped} filas que no entiendo.</p>}
          <div className="stack">
            <button
              type="button"
              className="btn btn-primary btn-block"
              onClick={() => {
                const text = pending.text
                setPending(null)
                void books.importBackup(text, 'merge')
              }}
            >
              Combinar con lo que ya tengo
            </button>
            <button type="button" className="btn btn-danger btn-block" onClick={() => setReplaceAsk(true)}>
              Reemplazar todo
            </button>
          </div>
        </Sheet>
      )}
      {pending && replaceAsk && (
        <Confirm
          title="¿Reemplazar todo?"
          body="Esto borra lo que hay en este aparato y deja solo el respaldo. El NIP de este aparato se queda."
          confirmLabel="Reemplazar"
          danger
          onClose={() => setReplaceAsk(false)}
          onConfirm={() => {
            const text = pending.text
            setPending(null)
            setReplaceAsk(false)
            void books.importBackup(text, 'replace')
          }}
        />
      )}
    </section>
  )
}

function SyncSection() {
  const books = useBooks()
  const configured = syncConfig() != null
  const [passphrase, setPassphrase] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  async function upload() {
    setBusy(true)
    setMessage(null)
    try {
      const payload = await encryptJson(books.backupJson(), passphrase)
      await uploadCiphertext(payload)
      books.setSyncEnabled(true)
      setMessage('Subí el respaldo cifrado. El servidor solo tiene el texto ilegible.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No pude sincronizar.')
    } finally {
      setBusy(false)
    }
  }

  async function download() {
    setBusy(true)
    setMessage(null)
    try {
      const payload = await downloadCiphertext()
      if (!payload) {
        setMessage('Todavía no hay un respaldo en el servidor.')
        return
      }
      const json = await decryptJson(payload, passphrase)
      const result = await books.importBackup(json, 'merge')
      setMessage(result.ok ? 'Combiné el respaldo del otro aparato.' : result.message)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No pude bajar el respaldo.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <article className="card">
      <h2>Sincronizar iPhone y iPad</h2>
      <p className="hint">
        Está apagado. Si lo usas, el respaldo se cifra en este aparato con una frase que solo tú sabes. El servidor guarda el cifrado, nunca los números en claro. Sin configuración, la app sigue igual.
      </p>
      {configured ? (
        <div className="stack">
          <label>
            Frase de cifrado
            <input type="password" autoComplete="off" value={passphrase} onChange={(event) => setPassphrase(event.target.value)} />
          </label>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void upload()}>
            Subir respaldo cifrado
          </button>
          <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void download()}>
            Bajar y combinar
          </button>
        </div>
      ) : (
        <p className="hint">Para activarlo hacen falta VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY, y la tabla del archivo SQL.</p>
      )}
      {message && <p>{message}</p>}
    </article>
  )
}

function CajasSection() {
  const books = useBooks()
  const [editing, setEditing] = useState<string | null>(null)
  const [opening, setOpening] = useState('')
  return (
    <article className="card">
      <h2>Cajas</h2>
      <p className="hint">Cada cartera tiene efectivo, banco y tarjeta. El saldo inicial se suma a los movimientos.</p>
      <ul className="plain-list">
        {books.cajas.map((caja) => (
          <li key={caja.id} className="category-row">
            <span>
              {caja.wallet === 'negocio' ? 'Negocio' : 'Personal'} · {caja.name}
            </span>
            {editing === caja.id ? (
              <form
                className="inline-form"
                onSubmit={(event) => {
                  event.preventDefault()
                  const openingCents = parseMoneyToCents(opening, { allowZero: true })
                  if (openingCents == null) return
                  void books.saveCaja({ ...caja, openingCents }).then((ok) => {
                    if (ok) setEditing(null)
                  })
                }}
              >
                <input value={opening} onChange={(event) => setOpening(event.target.value)} aria-label="Saldo inicial" />
                <button type="submit" className="btn btn-primary">
                  Ok
                </button>
              </form>
            ) : (
              <button
                type="button"
                className="text-btn"
                onClick={() => {
                  setEditing(caja.id)
                  setOpening((caja.openingCents / 100).toFixed(2))
                }}
              >
                Saldo inicial
              </button>
            )}
          </li>
        ))}
      </ul>
    </article>
  )
}

function CategoryEditor() {
  const books = useBooks()
  return (
    <article className="card" id="categorias">
      <h2>Categorías</h2>
      <p className="hint">Estas salen al anotar un movimiento. Ocultar una no borra el historial.</p>
      <CategoryGroup type="gasto" title="Gastos" />
      <CategoryGroup type="ingreso" title="Ingresos" />
      <ArchivedList categories={books.categories.filter((category) => category.archived)} />
    </article>
  )
}

function CategoryGroup({ type, title }: { type: MovementType; title: string }) {
  const books = useBooks()
  const [name, setName] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const rows = books.categories
    .filter((category) => category.type === type && !category.archived)
    .sort((a, b) => a.sortOrder - b.sortOrder)

  async function add(event: FormEvent) {
    event.preventDefault()
    const ok = await books.saveCategoryName({ name, type })
    if (ok) setName('')
  }

  return (
    <div className="category-group">
      <h3>{title}</h3>
      <ul className="plain-list">
        {rows.map((category) => (
          <li key={category.id}>
            {editing === category.id ? (
              <form
                className="inline-form"
                onSubmit={(event) => {
                  event.preventDefault()
                  void books.saveCategoryName({ id: category.id, name: draft, type }).then((ok) => {
                    if (ok) setEditing(null)
                  })
                }}
              >
                <input value={draft} maxLength={40} aria-label={`Nuevo nombre de ${category.name}`} onChange={(event) => setDraft(event.target.value)} />
                <button type="submit" className="btn btn-primary">
                  Guardar
                </button>
              </form>
            ) : (
              <div className="category-row">
                <span>{category.name}</span>
                <span className="row-actions">
                  <button
                    type="button"
                    className="text-btn"
                    onClick={() => {
                      setEditing(category.id)
                      setDraft(category.name)
                    }}
                  >
                    Renombrar
                  </button>
                  <button type="button" className="text-btn" onClick={() => void books.setCategoryArchived(category.id, true)}>
                    Ocultar
                  </button>
                </span>
              </div>
            )}
          </li>
        ))}
      </ul>
      <form className="inline-form" onSubmit={(event) => void add(event)}>
        <input
          value={name}
          maxLength={40}
          placeholder={`Nueva de ${title.toLowerCase()}`}
          aria-label={`Nueva categoría de ${title.toLowerCase()}`}
          onChange={(event) => setName(event.target.value)}
        />
        <button type="submit" className="btn btn-ghost">
          Agregar
        </button>
      </form>
    </div>
  )
}

function ArchivedList({ categories }: { categories: { id: string; name: string; type: MovementType }[] }) {
  const books = useBooks()
  const [open, setOpen] = useState(false)
  if (categories.length === 0) return null
  return (
    <div>
      <button type="button" className="text-btn" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        {open ? 'Ocultar archivadas' : `Categorías ocultas (${categories.length})`}
      </button>
      {open && (
        <ul className="plain-list">
          {categories.map((category) => (
            <li key={category.id} className="category-row">
              <span>
                {category.name} · {category.type === 'gasto' ? 'gasto' : 'ingreso'}
              </span>
              <button type="button" className="text-btn" onClick={() => void books.setCategoryArchived(category.id, false)}>
                Activar
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function PinFlow({ mode, onClose }: { mode: 'create' | 'change' | 'remove'; onClose: () => void }) {
  const books = useBooks()
  const [step, setStep] = useState<'current' | 'enter' | 'confirm' | 'warn'>(mode === 'create' ? 'enter' : 'current')
  const [first, setFirst] = useState('')
  const [value, setValue] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const known = books.settings.pinLength ?? 4
  const expected = step === 'current' ? known : step === 'confirm' ? first.length : 6

  async function submitCurrent(pin: string) {
    setBusy(true)
    const ok = await books.checkPin(pin)
    setBusy(false)
    if (!ok) {
      setValue('')
      setError('Ese NIP no es.')
      return
    }
    if (mode === 'remove') {
      setBusy(true)
      const cleared = await books.clearPin(pin)
      setBusy(false)
      if (cleared) onClose()
      return
    }
    setValue('')
    setError(null)
    setStep('enter')
  }

  async function submitConfirm(pin: string) {
    if (pin !== first) {
      setValue('')
      setError('No coinciden. Escríbelo otra vez.')
      return
    }
    if (mode === 'change') {
      setBusy(true)
      const ok = await books.setPin(pin)
      setBusy(false)
      if (ok) onClose()
      return
    }
    setStep('warn')
  }

  function onDigit(digit: string) {
    if (busy) return
    setError(null)
    const next = (value + digit).slice(0, expected)
    setValue(next)
    if (step === 'current' && next.length === known) void submitCurrent(next)
    if (step === 'confirm' && next.length === first.length) void submitConfirm(next)
  }

  const title =
    step === 'warn'
      ? 'Antes de activarlo'
      : step === 'current'
        ? mode === 'remove'
          ? 'Quitar NIP'
          : 'NIP actual'
        : step === 'confirm'
          ? 'Confírmalo'
          : 'Elige un NIP'

  return (
    <Sheet title={title} onClose={onClose}>
      {step === 'warn' ? (
        <>
          <p>Si olvidas este NIP no hay forma de recuperarlo. No se puede adivinar ni restablecer.</p>
          <p className="hint">Si quieres una copia de tus números, guarda el respaldo JSON antes de cerrar la app.</p>
          <button
            type="button"
            className="btn btn-primary btn-block"
            disabled={busy}
            onClick={() => {
              setBusy(true)
              void books.setPin(first).then((ok) => {
                setBusy(false)
                if (ok) onClose()
              })
            }}
          >
            Activar NIP
          </button>
        </>
      ) : (
        <>
          <p className="hint">
            {step === 'enter' && 'De 4 a 6 números.'}
            {step === 'confirm' && 'Escríbelo otra vez.'}
            {step === 'current' && mode === 'remove' && 'Después, cualquiera que abra tu iPhone entra a la app.'}
            {step === 'current' && mode === 'change' && 'Primero el que ya tienes.'}
          </p>
          <PinPad
            value={value}
            expected={expected}
            disabled={busy}
            onDigit={onDigit}
            onBackspace={() => setValue((current) => current.slice(0, -1))}
          />
          {step === 'enter' && (
            <button
              type="button"
              className="btn btn-primary btn-block"
              disabled={value.length < 4 || busy}
              onClick={() => {
                setFirst(value)
                setValue('')
                setError(null)
                setStep('confirm')
              }}
            >
              Continuar
            </button>
          )}
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
        </>
      )}
    </Sheet>
  )
}
