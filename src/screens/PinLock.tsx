import { useEffect, useState } from 'react'
import { useBooks } from '../store'
import { PinPad } from '../ui'

export function PinLock() {
  const books = useBooks()
  const expected = books.settings.pinLength ?? 4
  const [value, setValue] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const until = books.settings.pinLockedUntil ?? 0
  const locked = until > now
  const seconds = Math.max(1, Math.ceil((until - now) / 1000))

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 400)
    return () => window.clearInterval(id)
  }, [])

  async function submit(pin: string) {
    const result = await books.unlockWithPin(pin)
    if (result === 'ok') return
    setValue('')
    setError(result === 'locked' ? 'Demasiados intentos. Espera 30 segundos.' : 'Ese NIP no es.')
  }

  function onDigit(digit: string) {
    if (locked) return
    setError(null)
    const next = (value + digit).slice(0, expected)
    setValue(next)
    if (next.length === expected) void submit(next)
  }

  return (
    <main className="lock">
      <div className="brand-mark lg" aria-hidden="true">
        M
      </div>
      <h1>Mobstar Finanzas</h1>
      <p>Escribe tu NIP para entrar.</p>
      <PinPad
        value={value}
        expected={expected}
        disabled={locked}
        onDigit={onDigit}
        onBackspace={() => setValue((current) => current.slice(0, -1))}
      />
      {locked && (
        <p className="form-error" role="status">
          Demasiados intentos. Espera {seconds} s.
        </p>
      )}
      {!locked && error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <p className="hint center">Si lo olvidaste, no hay forma de recuperarlo. Tus datos siguen en este aparato.</p>
    </main>
  )
}
