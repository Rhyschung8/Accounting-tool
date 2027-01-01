// src/state/store.ts
import type { StorageAdapter, AppData, Settings } from '../storage/storage'
import { emptyAppData, ConflictError } from '../storage/storage'
import { makeEntry, type Entry } from '../domain/entry'
import { categorise } from '../domain/categoriser'
import { generateHomeOfficeMonths, monthlyBandPence } from '../domain/homeOffice'
import { getRates, type TaxYearRates } from '../config/taxYears'
import { currentTaxYear, taxYearOf } from '../domain/taxYear'

type Listener = () => void
type Updater = (s: AppData) => AppData

function withHomeOffice(data: AppData, taxYear: string): AppData {
  // R3 correction: use taxYearOf to match entries spanning TWO calendar years
  const kept = data.entries.filter(
    e => !(e.type === 'home_office' && e.source === 'auto' && taxYearOf(e.date) === taxYear),
  )
  const generated = generateHomeOfficeMonths(taxYear, data.settings.hoursPerWeekAtHome, getRates(taxYear))
  return { ...data, entries: [...kept, ...generated] }
}

/** The band the old code gave: weekly hours compared directly with HMRC's monthly bands. */
function oldWeeklyBandPence(hoursPerWeek: number, rates: TaxYearRates): number {
  let pence = 0
  for (const band of [...rates.homeOfficeBands].sort((a, b) => a.minHours - b.minHours)) {
    if (hoursPerWeek >= band.minHours) pence = band.monthlyPence
  }
  return pence
}

/**
 * One-off repair after the weekly-vs-monthly band bug. Only touches auto entries she
 * hasn't edited (amount still equals the old band for the hours they were made with);
 * deleted months stay deleted. If the current year got nothing under the old rule, fill it.
 */
function repairHomeOffice(data: AppData): AppData {
  const entries = data.entries.map(e => {
    if (e.type !== 'home_office' || e.source !== 'auto') return e
    const rates = getRates(taxYearOf(e.date))
    const hours = Number((e.details as { hoursPerWeek?: number } | undefined)?.hoursPerWeek ?? data.settings.hoursPerWeekAtHome)
    if (e.amountPence !== oldWeeklyBandPence(hours, rates)) return e
    const bandPence = monthlyBandPence(hours, rates)
    return { ...e, amountPence: bandPence, details: { ...(e.details ?? {}), bandPence } }
  })
  let repaired: AppData = { ...data, entries, settings: { ...data.settings, homeOfficeMonthlyFix: true } }
  const ty = currentTaxYear()
  const hasCurrentYear = entries.some(e => e.type === 'home_office' && e.source === 'auto' && taxYearOf(e.date) === ty)
  if (!hasCurrentYear && data.settings.hoursPerWeekAtHome > 0) repaired = withHomeOffice(repaired, ty)
  return repaired
}

export function createStore(adapter: StorageAdapter) {
  let state: AppData = emptyAppData()
  let loaded = false
  let queue: Promise<unknown> = Promise.resolve()
  let pending = 0
  let writes = 0
  const listeners = new Set<Listener>()
  const notify = () => listeners.forEach(l => l())

  // Saves run one at a time, each built from the latest state, so two quick taps never
  // race each other. State only changes after the save succeeds (no half-applied changes).
  function commit(update: Updater): Promise<void> {
    pending++
    const run = queue.then(async () => {
      if (!loaded) throw new Error('Cannot save before data has loaded')
      const next = update(state)
      try {
        await adapter.save(next)
      } catch (e) {
        if (e instanceof ConflictError) {
          try { state = await adapter.load(); notify() } catch { /* keep current state */ }
        }
        throw e
      }
      state = next
      writes++
      notify()
    }).finally(() => { pending-- })
    queue = run.catch(() => {})
    return run
  }

  return {
    getState: () => state,
    subscribe(l: Listener) { listeners.add(l); return () => listeners.delete(l) },

    async init() {
      state = await adapter.load()
      loaded = true
      if (!state.settings.homeOfficeMonthlyFix && state.settings.hoursPerWeekAtHome > 0) {
        try { await commit(repairHomeOffice) } catch { /* retried next open */ }
      }
    },

    /** Re-read from storage (e.g. when the tab regains focus). Never overrides a newer save. */
    async refresh() {
      if (!loaded || pending > 0) return
      const writesBefore = writes
      try {
        const fresh = await adapter.load()
        if (pending > 0 || writes !== writesBefore) return
        state = fresh
        notify()
      } catch { /* offline — keep what we have */ }
    },

    async addEntry(
      partial: Omit<Parameters<typeof makeEntry>[0], 'category'> & { category?: string },
    ) {
      let entry!: Entry
      await commit(s => {
        let category = partial.category
        let claimable = partial.claimable ?? true
        let details = partial.details
        if (partial.type === 'expense') {
          // C1: always run categorise so a fuel purchase can never be saved claimable,
          // even when the caller supplied a category (e.g. BoughtSomethingForm always does).
          const r = categorise(partial.description, s.learnedMerchants)
          const fuelExcluded = r.note === 'fuel_excluded'
          category = partial.category ?? r.category
          claimable = fuelExcluded ? false : (partial.claimable ?? true)
          if (fuelExcluded) {
            details = { ...(details ?? {}), fuelExcluded: true }
          }
        }
        entry = makeEntry({ ...partial, category: category ?? 'uncategorised', claimable, details })
        return { ...s, entries: [...s.entries, entry] }
      })
      return entry
    },

    async updateEntry(id: string, patch: Partial<Entry>) {
      await commit(s => ({ ...s, entries: s.entries.map(e => (e.id === id ? { ...e, ...patch } : e)) }))
    },

    async softDelete(id: string) {
      const now = new Date().toISOString()
      await commit(s => ({ ...s, entries: s.entries.map(e => (e.id === id ? { ...e, deletedAt: now } : e)) }))
    },

    async restore(id: string) {
      await commit(s => ({ ...s, entries: s.entries.map(e => (e.id === id ? { ...e, deletedAt: null } : e)) }))
    },

    async purgeExpired(days = 30) {
      const cutoff = Date.now() - days * 86_400_000
      await commit(s => ({
        ...s,
        entries: s.entries.filter(e => !e.deletedAt || new Date(e.deletedAt).getTime() > cutoff),
      }))
    },

    async learnMerchant(merchant: string, category: string) {
      await commit(s => ({ ...s, learnedMerchants: { ...s.learnedMerchants, [merchant.toLowerCase()]: category } }))
    },

    async setSettings(patch: Partial<Settings>) {
      await commit(s => ({ ...s, settings: { ...s.settings, ...patch } }))
    },

    async regenerateHomeOffice(taxYear: string) {
      await commit(s => withHomeOffice(s, taxYear))
    },

    /** Upload a receipt photo/PDF; returns the stored name to put on the entry's receiptFile. */
    uploadReceipt(file: File): Promise<string> {
      return adapter.saveReceipt(file)
    },

    /** A short-lived link to view a stored receipt, or null if it can't be found. */
    receiptUrl(name: string): Promise<string | null> {
      return adapter.readReceiptUrl(name)
    },

    /** Save the hours setting and rebuild home-office entries for the given years in one save. */
    async setHomeHours(hoursPerWeek: number, taxYears: string[]) {
      await commit(s => taxYears.reduce(withHomeOffice, {
        ...s,
        settings: { ...s.settings, hoursPerWeekAtHome: hoursPerWeek, homeOfficeMonthlyFix: true },
      }))
    },
  }
}
