// tests/ui/dataSafety.test.tsx
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { App } from '../../src/App'
import { StoreProvider } from '../../src/state/useStore'
import { createStore } from '../../src/state/store'
import { createMemoryStorage } from '../../src/storage/memoryStorage'
import { ConflictError } from '../../src/storage/storage'
import { GotPaidForm } from '../../src/ui/forms/GotPaidForm'
import { WorkedFromHomeForm } from '../../src/ui/forms/WorkedFromHomeForm'

afterEach(() => { vi.useRealTimers() })

describe('App load failure', () => {
  it('shows "Try again" instead of an empty account when loading fails, and recovers on retry', async () => {
    const adapter = createMemoryStorage({
      entries: [{
        id: 'e1', date: '2025-09-01', type: 'income', amountPence: 3000, description: 'Emma',
        category: 'income', claimable: true, source: 'manual', deletedAt: null,
      } as any],
    })
    const realLoad = adapter.load
    adapter.load = vi.fn().mockRejectedValueOnce(new Error('offline')).mockImplementation(realLoad)
    render(<App store={createStore(adapter)} cloud />)

    const retry = await screen.findByRole('button', { name: /try again/i })
    expect(screen.queryByText(/I got paid/)).not.toBeInTheDocument()

    fireEvent.click(retry)
    expect(await screen.findByText(/I got paid/)).toBeInTheDocument()
  })
})

describe('new tax year without configured rates', () => {
  it('still opens on 6 April 2027 and warns that rates are estimates', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-04-06T12:00:00Z'))
    render(<App store={createStore(createMemoryStorage())} cloud />)
    expect(await screen.findByText(/I got paid/)).toBeInTheDocument()
    expect(screen.getByText(/2027\/28 tax rates haven't been added/)).toBeInTheDocument()
  })
})

describe('failed saves', () => {
  async function mount(node: React.ReactElement, failWith: Error) {
    const adapter = createMemoryStorage()
    const store = createStore(adapter)
    await store.init()
    vi.spyOn(adapter, 'save').mockRejectedValueOnce(failWith)
    render(<StoreProvider store={store}>{node}</StoreProvider>)
    return store
  }

  it('shows a "not saved" message, keeps the form open, and saves nothing', async () => {
    const onDone = vi.fn()
    const store = await mount(<GotPaidForm onDone={onDone} />, new Error('network'))
    fireEvent.click(screen.getByText(/someone new/i))
    fireEvent.change(screen.getByLabelText(/amount/i), { target: { value: '30' } })
    fireEvent.click(screen.getByRole('button', { name: /save/i }))

    expect(await screen.findByText(/Not saved/)).toBeInTheDocument()
    expect(onDone).not.toHaveBeenCalled()
    expect(store.getState().entries).toHaveLength(0)
    expect(screen.getByRole('button', { name: /save/i })).not.toBeDisabled()
  })

  it('explains when another device changed the data', async () => {
    await mount(<GotPaidForm onDone={() => {}} />, new ConflictError())
    fireEvent.click(screen.getByText(/someone new/i))
    fireEvent.change(screen.getByLabelText(/amount/i), { target: { value: '30' } })
    fireEvent.click(screen.getByRole('button', { name: /save/i }))
    expect(await screen.findByText(/changed on another device/)).toBeInTheDocument()
  })
})

describe('WorkedFromHomeForm monthly conversion', () => {
  it('shows the monthly hours and amount for the weekly hours entered', async () => {
    const store = createStore(createMemoryStorage())
    await store.init()
    render(<StoreProvider store={store}><WorkedFromHomeForm onDone={() => {}} /></StoreProvider>)
    fireEvent.change(screen.getByLabelText(/hours per week/i), { target: { value: '12' } })
    await waitFor(() => expect(screen.getByText(/About 52 hours a month/)).toBeInTheDocument())
    expect(screen.getAllByText(/£18\.00/).length).toBeGreaterThan(0)
  })
})
