export const PIN_ITERATIONS = 120_000

export function isValidPin(pin: string): boolean {
  return /^\d{4,6}$/.test(pin)
}

function bytesToHex(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  return [...view].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

export function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(hex.length / 2)
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  }
  return out
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

function copyBytes(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  return copy
}

export async function hashPin(
  pin: string,
  salt?: Uint8Array,
  iterations = PIN_ITERATIONS,
): Promise<{ hash: string; salt: string; iterations: number }> {
  if (!isValidPin(pin)) throw new Error('NIP inválido')
  const saltBytes = salt ? copyBytes(salt) : crypto.getRandomValues(new Uint8Array(16))
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, [
    'deriveBits',
  ])
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltBytes, iterations, hash: 'SHA-256' },
    key,
    256,
  )
  return { hash: bytesToHex(bits), salt: bytesToHex(saltBytes), iterations }
}

export async function verifyPin(
  pin: string,
  hash: string,
  saltHex: string,
  iterations: number,
): Promise<boolean> {
  if (!isValidPin(pin) || !hash || !saltHex || iterations < 1) return false
  const next = await hashPin(pin, hexToBytes(saltHex), iterations)
  return timingSafeEqual(next.hash, hash)
}
