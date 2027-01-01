// tests/ui/reviewFollowups.test.tsx — fixes from the Dec 2026 independent review, items 6, 7, 9, 10 + CSV BOM.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { StoreProvider } from '../../src/state/useStore'
import { createStore } from '../../src/state/store'
import { createMemoryStorage } from '../../src/storage/memoryStorage'
import { DroveToLessonForm } from '../../src/ui/forms/DroveToLessonForm'
import { EditEntry } from '../../src/ui/EditEntry'
import { BoughtSomethingForm } from '../../src/ui/forms/BoughtSomethingForm'
import { FilingWalkthrough } from '../../src/ui/FilingWalkthrough'
import { HomeScreen } from '../../src/ui/HomeScreen'
import { YearEndScreen } from '../../src/ui/YearEndScreen'
import { localIsoDate, currentTaxYear } from '../../src/domain/taxYear'
import { tradingAllowanceSavingPence } from '../../src/domain/nudges'
import { milesBefore } from '../../src/domain/mileage'
import { getRates } from '../../src/config/taxYears'
import type { FilingFigures } from '../../src/domain/filingFigures'

async function setup() {
  const store = createStore(createMemoryStorage())
  await store.init()
  return store
}

afterEach(() => { vi.useRealTimers() })

describe('local dates (review item 10)', () => {
  it('uses the device time zone, not UTC, so 00:30 on 6 April is already the new tax year', () => {
    const justAfterMidnight = new Date(2026, 3, 6, 0, 30) // local time
    expect(localIsoDate(justAfterMidnight)).toBe('2026-04-06')
    expect(currentTaxYear(justAfterMidnight)).toBe('2026/27')
  })
})

describe('mileage form (review item 9)', () => {
  it('saves the journey on the chosen date, at that tax year\'s rate', async () => {
    const store = await setup()
    render(<StoreProvider store={store}><DroveToLessonForm onDone={() => {}} /></StoreProvider>)
    fireEvent.change(screen.getByLabelText('date'), { target: { value: '2026-01-10' } }) // 2025/26: 45p
    fireEvent.click(screen.getByText(/somewhere new/i))
    fireEvent.change(screen.getByLabelText(/destination/i), { target: { value: 'Kew' } })
    fireEvent.change(screen.getByLabelText(/miles/i), { target: { value: '10' } })
    fireEvent.click(screen.getByRole('button', { name: /save/i }))
    await waitFor(() => expect(store.getState().entries).toHaveLength(1))
    const j = store.getState().entries[0]
    expect(j.date).toBe('2026-01-10')
    expect(j.amountPence).toBe(10 * getRates('2025/26').mileageHigherPencePerMile)
  })

  it.each(['-5', 'abc', '', '0'])('refuses miles "%s" with a message', async (bad) => {
    const store = await setup()
    render(<StoreProvider store={store}><DroveToLessonForm onDone={() => {}} /></StoreProvider>)
    fireEvent.click(screen.getByText(/somewhere new/i))
    fireEvent.change(screen.getByLabelText(/destination/i), { target: { value: 'Kew' } })
    fireEvent.change(screen.getByLabelText(/miles/i), { target: { value: bad } })
    fireEvent.click(screen.getByRole('button', { name: /save/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/miles as a number/)
    expect(store.getState().entries).toHaveLength(0)
  })

  it('refuses an empty destination', async () => {
    const store = await setup()
    render(<StoreProvider store={store}><DroveToLessonForm onDone={() => {}} /></StoreProvider>)
    fireEvent.click(screen.getByText(/somewhere new/i))
    fireEvent.change(screen.getByLabelText(/miles/i), { target: { value: '6' } })
    fireEvent.click(screen.getByRole('button', { name: /save/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/where you drove/)
    expect(store.getState().entries).toHaveLength(0)
  })

  it('editing a journey\'s miles works the amount out again', async () => {
    const store = await setup()
    await store.addEntry({
      date: '2026-01-10', type: 'journey', amountPence: 270, description: 'Drove to Kew',
      category: 'travel', details: { destination: 'Kew', miles: 6, ratePence: 45 },
    })
    const entry = store.getState().entries[0]
    render(<StoreProvider store={store}><EditEntry entry={entry} onClose={() => {}} /></StoreProvider>)
    expect(screen.queryByLabelText('amount')).toBeNull()
    fireEvent.change(screen.getByLabelText('miles'), { target: { value: '10' } })
    fireEvent.click(screen.getByRole('button', { name: /save/i }))
    await waitFor(() => expect(store.getState().entries[0].amountPence).toBe(450))
    expect((store.getState().entries[0].details as { miles: number }).miles).toBe(10)
  })
})

describe('trading allowance in the filing walkthrough (review item 7)', () => {
  const rates = getRates('2025/26')
  const small: FilingFigures = {
    taxYear: '2025/26', turnoverPence: 2_000_000, expensesPence: 20_000,
    netPence: 1_980_000, isLoss: false, byCategory: [{ key: 'equipment', amountPence: 20_000 }],
  }

  it('is worth it when expenses are under £1,000 and not otherwise', () => {
    expect(tradingAllowanceSavingPence(small, 0, rates)).toBeGreaterThan(0)
    expect(tradingAllowanceSavingPence({ ...small, expensesPence: 150_000, netPence: 1_850_000 }, 0, rates)).toBe(0)
    expect(tradingAllowanceSavingPence({ ...small, turnoverPence: 80_000, netPence: 60_000 }, 0, rates)).toBe(0)
  })

  it('walks her through box 10.1 and leaves expenses out when the allowance wins', () => {
    const saving = tradingAllowanceSavingPence(small, 0, rates)
    render(<FilingWalkthrough figures={small} allowanceSavingPence={saving} tradingAllowancePence={rates.tradingAllowancePence} />)
    expect(screen.getByText(/칸 10\.1/)).toBeInTheDocument()
    expect(screen.getByText('£1,000.00')).toBeInTheDocument()
    expect(screen.getByText('£19,000.00')).toBeInTheDocument() // box 21 = turnover − £1,000
    expect(screen.queryByText('£19,800.00')).toBeNull()
    expect(screen.getAllByText(/leave box 20/).length).toBeGreaterThan(0)
  })
})

describe('trading allowance — follow-up checks', () => {
  it('is not used when no tax is due either way (profit under the personal allowance)', () => {
    const rates = getRates('2025/26')
    const low: FilingFigures = {
      taxYear: '2025/26', turnoverPence: 300_000, expensesPence: 20_000,
      netPence: 280_000, isLoss: false, byCategory: [],
    }
    expect(tradingAllowanceSavingPence(low, 0, rates)).toBe(0)
  })

  it('the Year-end summary tells her the same box 21 figure as the walkthrough', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2027, 0, 1, 12, 0))
    const store = await setup()
    await store.addEntry({ date: '2025-09-01', type: 'income', amountPence: 2_000_000, description: 'Lessons', category: 'income' })
    await store.addEntry({ date: '2025-09-02', type: 'expense', amountPence: 20_000, description: 'Sheet music', category: 'equipment' })
    render(<StoreProvider store={store}><YearEndScreen /></StoreProvider>)
    const note = screen.getByRole('note')
    expect(note).toHaveTextContent('£19,000.00')
    expect(screen.getAllByText('£19,000.00').length).toBeGreaterThanOrEqual(2) // summary note + box 21
  })
})

describe('local dates — BST boundary', () => {
  it('00:30 BST on 6 April (still 5 April in UTC) is the new tax year', () => {
    const d = new Date('2026-04-05T23:30:00Z') // = 00:30 on 6 April, UK summer time
    expect(localIsoDate(d)).toBe('2026-04-06')
    expect(currentTaxYear(d)).toBe('2026/27')
  })
})

describe('mileage — ordering and old entries', () => {
  it('milesBefore counts only earlier journeys in the same tax year', () => {
    const j = (id: string, date: string, miles: number) => ({
      id, date, type: 'journey' as const, amountPence: 0, description: '', category: 'travel',
      source: 'manual' as const, claimable: true, createdAt: `${date}T10:00:00Z`, details: { miles },
    })
    const entries = [j('a', '2026-04-05', 100), j('b', '2026-04-06', 20), j('c', '2026-05-01', 30), j('d', '2026-06-01', 40)]
    expect(milesBefore(entries, '2026-05-15', 'x', '2026-05-15T10:00:00Z')).toBe(50) // b + c, not a (last year) or d (later)
  })

  it('an old journey saved without miles can still be edited by amount', async () => {
    const store = await setup()
    await store.addEntry({ date: '2026-05-01', type: 'journey', amountPence: 300, description: 'Drove to Kew', category: 'travel' })
    const entry = store.getState().entries[0]
    render(<StoreProvider store={store}><EditEntry entry={entry} onClose={() => {}} /></StoreProvider>)
    fireEvent.change(screen.getByLabelText('description'), { target: { value: 'Drove to Kew Gardens' } })
    fireEvent.click(screen.getByRole('button', { name: /save/i }))
    await waitFor(() => expect(store.getState().entries[0].description).toBe('Drove to Kew Gardens'))
    expect(store.getState().entries[0].amountPence).toBe(300)
  })
})

describe('tips follow the return being filed (review item 6)', () => {
  it('on 1 Jan 2027 the home tips and year-end screen use 2025/26', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2027, 0, 1, 12, 0))
    const store = await setup()
    await store.addEntry({ date: '2025-09-01', type: 'income', amountPence: 2_000_000, description: 'Lessons', category: 'income' })
    const { unmount } = render(<StoreProvider store={store}><HomeScreen /></StoreProvider>)
    expect(screen.getByText(/For the 2025\/26 tax year/)).toBeInTheDocument()
    expect(screen.getByText(/trading allowance may be better/)).toBeInTheDocument()
    unmount()
    render(<StoreProvider store={store}><YearEndScreen /></StoreProvider>)
    expect((screen.getByRole('combobox', { name: /tax year/i }) as HTMLSelectElement).value).toBe('2025/26')
  })
})

describe('receipts (review item 8)', () => {
  const photo = () => new File(['jpeg-bytes'], 'receipt.jpg', { type: 'image/jpeg' })

  it('"Bought something" uploads the chosen photo and links it to the entry', async () => {
    const store = await setup()
    render(<StoreProvider store={store}><BoughtSomethingForm onDone={() => {}} /></StoreProvider>)
    fireEvent.change(screen.getByLabelText('amount'), { target: { value: '250' } })
    fireEvent.change(screen.getByLabelText('what'), { target: { value: 'Keyboard stand' } })
    fireEvent.change(screen.getByLabelText('receipt'), { target: { files: [photo()] } })
    fireEvent.click(screen.getByRole('button', { name: /save/i }))
    await waitFor(() => expect(store.getState().entries).toHaveLength(1))
    expect(store.getState().entries[0].receiptFile).toMatch(/receipt\.jpg$/)
  })

  it('keeps the form open with a message if the upload fails, and saves nothing', async () => {
    const storage = createMemoryStorage()
    storage.saveReceipt = vi.fn().mockRejectedValue(new Error('offline'))
    const store = createStore(storage)
    await store.init()
    const onDone = vi.fn()
    render(<StoreProvider store={store}><BoughtSomethingForm onDone={onDone} /></StoreProvider>)
    fireEvent.change(screen.getByLabelText('amount'), { target: { value: '250' } })
    fireEvent.change(screen.getByLabelText('what'), { target: { value: 'Keyboard stand' } })
    fireEvent.change(screen.getByLabelText('receipt'), { target: { files: [photo()] } })
    fireEvent.click(screen.getByRole('button', { name: /save/i }))
    expect(await screen.findByText(/receipt didn't upload/)).toBeInTheDocument()
    expect(store.getState().entries).toHaveLength(0)
    expect(onDone).not.toHaveBeenCalled()
  })

  it('refuses a file that isn\'t a photo or PDF', async () => {
    const store = await setup()
    render(<StoreProvider store={store}><BoughtSomethingForm onDone={() => {}} /></StoreProvider>)
    fireEvent.change(screen.getByLabelText('receipt'), { target: { files: [new File(['x'], 'a.zip', { type: 'application/zip' })] } })
    expect(screen.getByRole('alert')).toHaveTextContent(/photo or a PDF/)
  })

  it('an existing expense can get a receipt from the edit screen, and then shows a view link', async () => {
    const store = await setup()
    await store.addEntry({ date: '2026-05-01', type: 'expense', amountPence: 25_000, description: 'Keyboard stand', category: 'equipment' })
    const entry = store.getState().entries[0]
    const { unmount } = render(<StoreProvider store={store}><EditEntry entry={entry} onClose={() => {}} /></StoreProvider>)
    fireEvent.change(screen.getByLabelText('receipt'), { target: { files: [photo()] } })
    fireEvent.click(screen.getByRole('button', { name: /save/i }))
    await waitFor(() => expect(store.getState().entries[0].receiptFile).toBeTruthy())
    unmount()
    render(<StoreProvider store={store}><EditEntry entry={store.getState().entries[0]} onClose={() => {}} /></StoreProvider>)
    expect(await screen.findByRole('link', { name: /view receipt/i })).toHaveAttribute('href', expect.stringContaining('receipt.jpg'))
  })
})

describe('CSV export', () => {
  it('starts with a UTF-8 BOM so Excel shows Korean correctly', async () => {
    const store = await setup()
    let blob: Blob | undefined
    const create = vi.fn((b: Blob) => { blob = b; return 'blob:x' })
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: vi.fn() })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    render(<StoreProvider store={store}><HomeScreen /></StoreProvider>)
    fireEvent.click(screen.getByText(/Export/))
    expect(blob).toBeDefined()
    const buf = await new Promise<ArrayBuffer>(resolve => {
      const r = new FileReader()
      r.onload = () => resolve(r.result as ArrayBuffer)
      r.readAsArrayBuffer(blob!)
    })
    const bytes = new Uint8Array(buf)
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
    click.mockRestore()
  })
})
