import type { TaxYearRates } from '../config/taxYears'
import { makeEntry, type Entry } from './entry'
import { taxYearBounds } from './taxYear'

// HMRC's bands are hours per MONTH; the app asks for hours per week (easier to estimate).
// Rounded down so the band is never over-claimed. Multiply before dividing to avoid 51.999….
export function hoursPerMonthFromWeekly(hoursPerWeek: number): number {
  return Math.floor((hoursPerWeek * 52) / 12)
}

export function monthlyBandPence(hoursPerWeek: number, rates: TaxYearRates): number {
  const hoursPerMonth = hoursPerMonthFromWeekly(hoursPerWeek)
  let pence = 0
  for (const band of [...rates.homeOfficeBands].sort((a, b) => a.minHours - b.minHours)) {
    if (hoursPerMonth >= band.minHours) pence = band.monthlyPence
  }
  return pence
}

export function generateHomeOfficeMonths(
  taxYear: string,
  hoursPerWeek: number,
  rates: TaxYearRates,
): Entry[] {
  const bandPence = monthlyBandPence(hoursPerWeek, rates)
  if (bandPence === 0) return []
  const startYear = Number(taxYear.split('/')[0])
  const { start: taxYearStart } = taxYearBounds(taxYear)
  const entries: Entry[] = []
  for (let i = 0; i < 12; i++) {
    const monthIndex = (3 + i) % 12          // April = index 3
    const year = monthIndex >= 3 ? startYear : startYear + 1
    const mm = String(monthIndex + 1).padStart(2, '0')
    const monthKey = `${year}-${mm}`
    const date = i === 0 ? taxYearStart : `${monthKey}-01`
    entries.push(makeEntry({
      date,
      type: 'home_office',
      amountPence: bandPence,
      description: '재택근무 / Working from home',
      category: 'home_office',
      source: 'auto',
      details: { month: monthKey, hoursPerWeek, bandPence },
    }))
  }
  return entries
}
