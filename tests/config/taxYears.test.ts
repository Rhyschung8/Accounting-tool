// tests/config/taxYears.test.ts
import { describe, it, expect, vi } from 'vitest'
import { getRates, ratesAreConfirmed, selectableTaxYears, TAX_YEARS } from '../../src/config/taxYears'

describe('tax year config', () => {
  it('has both required years', () => {
    expect(Object.keys(TAX_YEARS)).toEqual(expect.arrayContaining(['2025/26', '2026/27']))
  })
  it('borrows the latest configured rates for a future year instead of crashing', () => {
    expect(getRates('2027/28')).toBe(TAX_YEARS['2026/27'])
    expect(ratesAreConfirmed('2027/28')).toBe(false)
    expect(ratesAreConfirmed('2026/27')).toBe(true)
  })
  it('borrows the earliest configured rates for an older year', () => {
    expect(getRates('2020/21')).toBe(TAX_YEARS['2025/26'])
  })
  it('lists the current tax year in the pickers even before its rates are added', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2027-04-06T12:00:00Z'))
    try {
      expect(selectableTaxYears()[0]).toBe('2027/28')
      expect(selectableTaxYears()).toContain('2025/26')
    } finally {
      vi.useRealTimers()
    }
  })
  it('throws clearly for a malformed year', () => {
    expect(() => getRates('nonsense')).toThrow(/no tax rates/i)
  })
  it('home-office bands are ascending by hours', () => {
    for (const y of Object.values(TAX_YEARS)) {
      const hours = y.homeOfficeBands.map(b => b.minHours)
      expect([...hours].sort((a, b) => a - b)).toEqual(hours)
    }
  })
  it('class 4 lower threshold is below upper', () => {
    for (const y of Object.values(TAX_YEARS)) {
      expect(y.class4LowerPence).toBeLessThan(y.class4UpperPence)
    }
  })
})
