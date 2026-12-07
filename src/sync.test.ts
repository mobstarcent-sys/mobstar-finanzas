import { describe, expect, it } from 'vitest'
import { decryptJson, encryptJson } from './sync'

describe('sync cipher', () => {
  it('round-trips json and rejects the wrong passphrase', async () => {
    const secret = '{"app":"mobstar-finanzas","ventas":1200}'
    const payload = await encryptJson(secret, 'frase-secreta', { iterations: 1_000 })
    expect(payload.ciphertext).not.toContain('mobstar')
    expect(payload.ciphertext).not.toContain('frase')
    expect(await decryptJson(payload, 'frase-secreta')).toBe(secret)
    await expect(decryptJson(payload, 'otra-frase-larga')).rejects.toThrow(/no abre/)
  })
})
