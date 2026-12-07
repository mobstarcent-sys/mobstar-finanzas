import { describe, expect, it } from 'vitest'
import {
  currentMonth,
  daysInMonth,
  foldText,
  formatDayLabel,
  formatMonthLabel,
  HIDDEN_MONEY,
  parseMoneyToCents,
  shiftMonth,
  todayISO,
} from './money'

describe('parseMoneyToCents', () => {
  it('reads plain pesos and cents', () => {
    expect(parseMoneyToCents('1500')).toBe(150_000)
    expect(parseMoneyToCents('1500.5')).toBe(150_050)
    expect(parseMoneyToCents('1500.50')).toBe(150_050)
    expect(parseMoneyToCents('0.5')).toBe(50)
  })

  it('accepts Mexican and typed separators', () => {
    expect(parseMoneyToCents('$1,500.50')).toBe(150_050)
    expect(parseMoneyToCents('1500,50')).toBe(150_050)
    expect(parseMoneyToCents('1.500,50')).toBe(150_050)
    expect(parseMoneyToCents('1,500')).toBe(150_000)
    expect(parseMoneyToCents('1.500')).toBe(150_000)
    expect(parseMoneyToCents('12,5')).toBe(1_250)
  })

  it('rejects empty, zero, and junk unless zero is allowed', () => {
    expect(parseMoneyToCents('')).toBeNull()
    expect(parseMoneyToCents('0')).toBeNull()
    expect(parseMoneyToCents('0', { allowZero: true })).toBe(0)
    expect(parseMoneyToCents('abc')).toBeNull()
    expect(parseMoneyToCents('-20')).toBeNull()
  })
})

describe('dates', () => {
  const today = new Date(2026, 11, 7)

  it('uses the local calendar, not UTC', () => {
    expect(todayISO(today)).toBe('2026-12-07')
    expect(currentMonth(today)).toBe('2026-12')
    expect(formatMonthLabel('2026-12')).toBe('Diciembre 2026')
    expect(formatDayLabel('2026-12-07', '2026-12-07')).toBe('Hoy')
    expect(formatDayLabel('2026-12-06', '2026-12-07')).toBe('Ayer')
    expect(formatDayLabel('2026-02-02', '2026-12-07')).toBe('2 febrero 2026')
  })

  it('counts February and shifts across years', () => {
    expect(daysInMonth(2026, 1)).toBe(28)
    expect(daysInMonth(2028, 1)).toBe(29)
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
  })
})

describe('foldText', () => {
  it('ignores accents and case', () => {
    expect(foldText('Envíos')).toBe('envios')
    expect(HIDDEN_MONEY).toBe('$ •••••')
  })
})
