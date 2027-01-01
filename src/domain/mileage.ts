import type { TaxYearRates } from '../config/taxYears'
import type { Entry } from './entry'
import { taxYearOf } from './taxYear'

export function mileagePence(miles: number, rates: TaxYearRates, milesAlreadyThisYear = 0): number {
  const remainingHigher = Math.max(0, rates.mileageThresholdMiles - milesAlreadyThisYear)
  const higherMiles = Math.min(miles, remainingHigher)
  const lowerMiles = miles - higherMiles
  return Math.round(
    higherMiles * rates.mileageHigherPencePerMile +
    lowerMiles * rates.mileageLowerPencePerMile,
  )
}

/** A single journey's miles: a real positive number, and not absurdly large (a typo guard). */
export function isValidMiles(miles: number): boolean {
  return Number.isFinite(miles) && miles > 0 && miles <= 1000
}

export function journeyMiles(e: Entry): number {
  return ((e.details ?? {}) as { miles?: number }).miles ?? 0
}

/**
 * Miles driven on other journeys earlier in the same tax year as `date`
 * (earlier date, or same date but created earlier), so the 10,000-mile
 * split is applied in date order when a journey is edited.
 */
export function milesBefore(entries: Entry[], date: string, exceptId: string, createdAt: string): number {
  const year = taxYearOf(date)
  return entries
    .filter(e => e.type === 'journey' && !e.deletedAt && e.id !== exceptId && taxYearOf(e.date) === year)
    .filter(e => e.date < date || (e.date === date && e.createdAt < createdAt))
    .reduce((sum, e) => sum + journeyMiles(e), 0)
}
