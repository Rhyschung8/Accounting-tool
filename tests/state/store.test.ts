// tests/state/store.test.ts
import { describe, it, expect, vi } from 'vitest'
import { createStore } from '../../src/state/store'
import { createMemoryStorage } from '../../src/storage/memoryStorage'
import { ConflictError, DEFAULT_SETTINGS } from '../../src/storage/storage'
import { generateHomeOfficeMonths } from '../../src/domain/homeOffice'
import { getRates } from '../../src/config/taxYears'
import { taxYearOf } from '../../src/domain/taxYear'

async function freshStore() {
  const store = createStore(createMemoryStorage())
  await store.init()
  return store
}

describe('store', () => {
  it('adds an income entry', async () => {
    const s = await freshStore()
    await s.addEntry({ date: '2025-09-01', type: 'income', amountPence: 3000, description: 'Emma', category: 'income' })
    expect(s.getState().entries).toHaveLength(1)
  })
  it('auto-categorises an expense with no category', async () => {
    const s = await freshStore()
    await s.addEntry({ date: '2025-09-02', type: 'expense', amountPence: 2000, description: 'Sheet music' })
    expect(s.getState().entries[0].category).toBe('equipment')
  })
  it('marks detected fuel not claimable', async () => {
    const s = await freshStore()
    await s.addEntry({ date: '2025-09-02', type: 'expense', amountPence: 5000, description: 'Shell garage' })
    expect(s.getState().entries[0].claimable).toBe(false)
  })
  it('forces fuel not claimable even when a category is supplied (C1)', async () => {
    const s = await freshStore()
    await s.addEntry({ type: 'expense', category: 'travel', description: 'Shell petrol', amountPence: 4000, date: '2025-09-02' })
    expect(s.getState().entries[0].claimable).toBe(false)
  })
  it('soft-deletes and restores', async () => {
    const s = await freshStore()
    await s.addEntry({ date: '2025-09-01', type: 'income', amountPence: 3000, description: 'Emma', category: 'income' })
    const id = s.getState().entries[0].id
    await s.softDelete(id)
    expect(s.getState().entries[0].deletedAt).toBeTruthy()
    await s.restore(id)
    expect(s.getState().entries[0].deletedAt).toBeNull()
  })
  it('learns a merchant and applies it next time', async () => {
    const s = await freshStore()
    await s.learnMerchant('Hobgoblin Music', 'equipment')
    await s.addEntry({ date: '2025-09-03', type: 'expense', amountPence: 1500, description: 'HOBGOBLIN MUSIC LONDON' })
    expect(s.getState().entries[0].category).toBe('equipment')
  })
  it('regenerates home-office months from settings', async () => {
    const s = await freshStore()
    await s.setSettings({ hoursPerWeekAtHome: 30 })
    await s.regenerateHomeOffice('2025/26')
    const autos = s.getState().entries.filter(e => e.type === 'home_office')
    expect(autos).toHaveLength(12)
  })
  it('regenerateHomeOffice is idempotent (R3 regression)', async () => {
    const s = await freshStore()
    await s.setSettings({ hoursPerWeekAtHome: 30 })
    await s.regenerateHomeOffice('2025/26')
    await s.regenerateHomeOffice('2025/26')
    const autos = s.getState().entries.filter(e => e.type === 'home_office')
    expect(autos).toHaveLength(12)
  })
  it('getState is defined before init() resolves', () => {
    const store = createStore(createMemoryStorage())
    const state = store.getState()
    expect(state).toBeDefined()
    expect(state.entries).toEqual([])
  })
  it('persists entries via adapter across store instances', async () => {
    const adapter = createMemoryStorage()
    const store1 = createStore(adapter)
    await store1.init()
    await store1.addEntry({ date: '2025-09-01', type: 'income', amountPence: 5000, description: 'Test income', category: 'income' })

    const store2 = createStore(adapter)
    await store2.init()
    expect(store2.getState().entries).toHaveLength(1)
    expect(store2.getState().entries[0].description).toBe('Test income')
  })

  it('refuses to save if the initial load failed, so stored data is never overwritten', async () => {
    const adapter = createMemoryStorage({ entries: [] })
    const save = vi.spyOn(adapter, 'save')
    adapter.load = vi.fn().mockRejectedValue(new Error('offline'))
    const s = createStore(adapter)
    await expect(s.init()).rejects.toThrow('offline')
    await expect(
      s.addEntry({ date: '2025-09-01', type: 'income', amountPence: 3000, description: 'Emma', category: 'income' }),
    ).rejects.toThrow(/before data has loaded/)
    expect(save).not.toHaveBeenCalled()
  })
  it('leaves state unchanged when a save fails, so retrying does not duplicate', async () => {
    const adapter = createMemoryStorage()
    const s = createStore(adapter)
    await s.init()
    const before = s.getState()
    vi.spyOn(adapter, 'save').mockRejectedValueOnce(new Error('network'))
    await expect(
      s.addEntry({ date: '2025-09-01', type: 'income', amountPence: 3000, description: 'Emma', category: 'income' }),
    ).rejects.toThrow('network')
    expect(s.getState()).toBe(before)
    await s.addEntry({ date: '2025-09-01', type: 'income', amountPence: 3000, description: 'Emma', category: 'income' })
    expect(s.getState().entries).toHaveLength(1)
  })
  it('reloads the latest data on a conflict and rethrows', async () => {
    const adapter = createMemoryStorage()
    const s = createStore(adapter)
    await s.init()
    // another device saved an entry meanwhile
    const other = createStore(adapter)
    await other.init()
    await other.addEntry({ date: '2025-09-02', type: 'income', amountPence: 4000, description: 'Phone entry', category: 'income' })
    vi.spyOn(adapter, 'save').mockRejectedValueOnce(new ConflictError())
    await expect(
      s.addEntry({ date: '2025-09-01', type: 'income', amountPence: 3000, description: 'Laptop entry', category: 'income' }),
    ).rejects.toBeInstanceOf(ConflictError)
    expect(s.getState().entries.map(e => e.description)).toEqual(['Phone entry'])
  })
  it('refresh() picks up changes saved by another device', async () => {
    const adapter = createMemoryStorage()
    const s = createStore(adapter)
    await s.init()
    const other = createStore(adapter)
    await other.init()
    await other.addEntry({ date: '2025-09-02', type: 'income', amountPence: 4000, description: 'Phone entry', category: 'income' })
    await s.refresh()
    expect(s.getState().entries).toHaveLength(1)
  })
  it('getState returns a new object after each change (so React re-renders)', async () => {
    const s = await freshStore()
    const before = s.getState()
    await s.setSettings({ textSize: 'xlarge' })
    expect(s.getState()).not.toBe(before)
  })
  it('setHomeHours saves hours and rebuilds the given years in one save', async () => {
    const adapter = createMemoryStorage()
    const s = createStore(adapter)
    await s.init()
    const save = vi.spyOn(adapter, 'save')
    await s.setHomeHours(12, ['2025/26'])
    expect(save).toHaveBeenCalledTimes(1)
    const autos = s.getState().entries.filter(e => e.type === 'home_office')
    expect(autos).toHaveLength(12)
    expect(autos.every(e => e.amountPence === 1800)).toBe(true)
  })
  it('on load, rebuilds home-office entries created under the old weekly-vs-monthly rule, once', async () => {
    // Old rule gave 30 hrs/week the £10 (25-50/month) band; correct is £26 (≈130 hrs/month).
    const staleEntries = generateHomeOfficeMonths('2025/26', 30, getRates('2025/26'))
      .map(e => ({ ...e, amountPence: 1000 }))
    const adapter = createMemoryStorage({
      settings: { ...DEFAULT_SETTINGS, hoursPerWeekAtHome: 30 },
      entries: staleEntries,
    })
    const s = createStore(adapter)
    await s.init()
    const autos2025 = s.getState().entries.filter(e => e.type === 'home_office' && taxYearOf(e.date) === '2025/26')
    expect(autos2025).toHaveLength(12)
    expect(autos2025.every(e => e.amountPence === 2600)).toBe(true)
    expect(s.getState().settings.homeOfficeMonthlyFix).toBe(true)
    const reloaded = await adapter.load()
    expect(reloaded.settings.homeOfficeMonthlyFix).toBe(true)
  })
  it('does not rebuild home-office entries again once repaired', async () => {
    const adapter = createMemoryStorage({
      settings: { ...DEFAULT_SETTINGS, hoursPerWeekAtHome: 30, homeOfficeMonthlyFix: true },
    })
    const save = vi.spyOn(adapter, 'save')
    await createStore(adapter).init()
    expect(save).not.toHaveBeenCalled()
  })
  // Mimics the real database: a save only succeeds if nothing was saved since this store last loaded/saved.
  function versionedStorage() {
    const inner = createMemoryStorage()
    let serverVersion = 0
    let seen = -1
    return {
      ...inner,
      async load() { seen = serverVersion; return inner.load() },
      async save(d: Parameters<typeof inner.save>[0]) {
        const expected = seen
        await new Promise(r => setTimeout(r, 1))
        if (expected !== serverVersion) throw new ConflictError()
        await inner.save(d)
        serverVersion++
        seen = serverVersion
      },
    }
  }

  it('two quick saves on the same device both land (no false conflict)', async () => {
    const adapter = versionedStorage()
    const s = createStore(adapter)
    await s.init()
    await Promise.all([
      s.setSettings({ textSize: 'xlarge' }),
      s.setSettings({ spouseIsBasicRateTaxpayer: true }),
    ])
    const stored = await adapter.load()
    expect(stored.settings.textSize).toBe('xlarge')
    expect(stored.settings.spouseIsBasicRateTaxpayer).toBe(true)
  })
  it('a refresh that finishes after a save does not undo the save', async () => {
    const adapter = createMemoryStorage()
    const s = createStore(adapter)
    await s.init()
    const realLoad = adapter.load
    let releaseLoad!: () => void
    adapter.load = () => { const snapshot = realLoad(); return new Promise(resolve => { releaseLoad = () => resolve(snapshot) }) }
    const refreshing = s.refresh()
    await s.addEntry({ date: '2025-09-01', type: 'income', amountPence: 3000, description: 'Emma', category: 'income' })
    releaseLoad()
    await refreshing
    expect(s.getState().entries).toHaveLength(1)
  })
  it('repair leaves home-office months she edited or deleted alone', async () => {
    const months = generateHomeOfficeMonths('2025/26', 30, getRates('2025/26')).map(e => ({ ...e, amountPence: 1000 }))
    months[0] = { ...months[0], amountPence: 1500 }                    // edited by her
    months[1] = { ...months[1], deletedAt: '2025-06-01T00:00:00.000Z' } // deleted by her
    const adapter = createMemoryStorage({
      settings: { ...DEFAULT_SETTINGS, hoursPerWeekAtHome: 30 },
      entries: months,
    })
    const s = createStore(adapter)
    await s.init()
    const byId = new Map(s.getState().entries.map(e => [e.id, e]))
    expect(byId.get(months[0].id)!.amountPence).toBe(1500)
    expect(byId.get(months[1].id)!.deletedAt).toBe('2025-06-01T00:00:00.000Z')
    expect(byId.get(months[2].id)!.amountPence).toBe(2600)
  })
})
