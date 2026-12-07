const textEncoder = new TextEncoder()
const textDecoder = new TextDecoder()

export const SYNC_ITERATIONS = 210_000

function copyBytes(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  return copy
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

function base64ToBytes(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i)
  return out
}

async function deriveKey(passphrase: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', textEncoder.encode(passphrase), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: copyBytes(salt), iterations, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

export async function encryptJson(
  json: string,
  passphrase: string,
  options?: { salt?: Uint8Array; iterations?: number },
): Promise<{ ciphertext: string; iv: string; salt: string; iterations: number }> {
  if (passphrase.trim().length < 8) throw new Error('La frase necesita al menos 8 caracteres.')
  const iterations = options?.iterations ?? SYNC_ITERATIONS
  const salt = options?.salt ? copyBytes(options.salt) : crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await deriveKey(passphrase, salt, iterations)
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, textEncoder.encode(json))
  return {
    ciphertext: bytesToBase64(new Uint8Array(cipher)),
    iv: bytesToBase64(iv),
    salt: bytesToBase64(salt),
    iterations,
  }
}

export async function decryptJson(
  payload: { ciphertext: string; iv: string; salt: string; iterations: number },
  passphrase: string,
): Promise<string> {
  const key = await deriveKey(passphrase, base64ToBytes(payload.salt), payload.iterations)
  try {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: base64ToBytes(payload.iv) },
      key,
      base64ToBytes(payload.ciphertext),
    )
    return textDecoder.decode(plain)
  } catch {
    throw new Error('Esa frase no abre el respaldo.')
  }
}

export function syncConfig(): { url: string; key: string } | null {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim()
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()
  if (!url || !key) return null
  return { url: url.replace(/\/$/, ''), key }
}

export async function uploadCiphertext(
  payload: { ciphertext: string; iv: string; salt: string; iterations: number },
  config = syncConfig(),
): Promise<void> {
  if (!config) throw new Error('Falta la configuración de Supabase.')
  const response = await fetch(`${config.url}/rest/v1/mobstar_sync`, {
    method: 'POST',
    headers: {
      apikey: config.key,
      Authorization: `Bearer ${config.key}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates',
    },
    body: JSON.stringify({
      id: 'libros',
      ciphertext: payload.ciphertext,
      iv: payload.iv,
      salt: payload.salt,
      kdf_iters: payload.iterations,
      updated_at: new Date().toISOString(),
    }),
  })
  if (!response.ok) throw new Error('No pude subir el respaldo cifrado.')
}

export async function downloadCiphertext(
  config = syncConfig(),
): Promise<{ ciphertext: string; iv: string; salt: string; iterations: number } | null> {
  if (!config) throw new Error('Falta la configuración de Supabase.')
  const response = await fetch(`${config.url}/rest/v1/mobstar_sync?id=eq.libros&select=ciphertext,iv,salt,kdf_iters`, {
    headers: { apikey: config.key, Authorization: `Bearer ${config.key}` },
  })
  if (!response.ok) throw new Error('No pude bajar el respaldo cifrado.')
  const rows = (await response.json()) as Array<{ ciphertext: string; iv: string; salt: string; kdf_iters: number }>
  const row = rows[0]
  if (!row) return null
  return { ciphertext: row.ciphertext, iv: row.iv, salt: row.salt, iterations: row.kdf_iters }
}
