import { describe, expect, it } from 'vitest'
import { hashPin, isValidPin, verifyPin } from './pin'

describe('pin', () => {
  it('accepts 4 to 6 digits', () => {
    expect(isValidPin('1234')).toBe(true)
    expect(isValidPin('123456')).toBe(true)
    expect(isValidPin('123')).toBe(false)
    expect(isValidPin('12345a')).toBe(false)
  })

  it('hashes with a salt and checks the same NIP', async () => {
    const stored = await hashPin('2468', undefined, 1_000)
    expect(stored.hash).not.toContain('2468')
    expect(await verifyPin('2468', stored.hash, stored.salt, stored.iterations)).toBe(true)
    expect(await verifyPin('2469', stored.hash, stored.salt, stored.iterations)).toBe(false)
    expect(await verifyPin('2468', stored.hash, stored.salt, stored.iterations - 1)).toBe(false)
  })
})
