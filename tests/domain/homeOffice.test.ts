import { describe, it, expect } from 'vitest'
import { monthlyBandPence, generateHomeOfficeMonths } from '../../src/domain/homeOffice'
import { getRates } from '../../src/config/taxYears'
import { taxYearOf } from '../../src/domain/taxYear'

const r = getRates('2025/26')

describe('monthlyBandPence', () => {
  // Input is hours per WEEK; HMRC bands are per MONTH (25-50 £10, 51-100 £18, 101+ £26).
  it('is zero below 25 hours a month (5 hrs/week ≈ 22/month)', () => { expect(monthlyBandPence(5, r)).toBe(0) })
  it('picks the 25-50 band for 10 hrs/week (≈ 43/month)', () => { expect(monthlyBandPence(10, r)).toBe(1000) })
  it('picks the 51-100 band for 12 hrs/week (≈ 52/month)', () => { expect(monthlyBandPence(12, r)).toBe(1800) })
  it('rounds monthly hours down so the band is never over-claimed (5.7 hrs/week ≈ 24.7)', () => {
    expect(monthlyBandPence(5.7, r)).toBe(0)
  })
  it('picks the 101+ band for 25 hrs/week (≈ 108/month)', () => { expect(monthlyBandPence(25, r)).toBe(2600) })
  it('picks the highest band when hours are high', () => {
    expect(monthlyBandPence(120, r)).toBe(r.homeOfficeBands[r.homeOfficeBands.length - 1].monthlyPence)
  })
})

describe('generateHomeOfficeMonths', () => {
  it('creates twelve monthly entries', () => {
    const entries = generateHomeOfficeMonths('2025/26', 30, r)
    expect(entries).toHaveLength(12)
    expect(entries.every(e => e.type === 'home_office' && e.source === 'auto')).toBe(true)
    expect(entries.every(e => e.category === 'home_office')).toBe(true)
  })
  it('creates none when hours are below the lowest band', () => {
    expect(generateHomeOfficeMonths('2025/26', 5, r)).toHaveLength(0)
  })
  it('every generated entry has a date within the requested tax year', () => {
    const taxYear = '2025/26'
    const entries = generateHomeOfficeMonths(taxYear, 30, r)
    for (const entry of entries) {
      expect(taxYearOf(entry.date)).toBe(taxYear)
    }
  })
})
