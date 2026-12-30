// src/ui/forms/DroveToLessonForm.tsx
import { useMemo, useState } from 'react'
import { useStore } from '../../state/useStore'
import { mileagePence } from '../../domain/mileage'
import { getRates } from '../../config/taxYears'
import { currentTaxYear, taxYearOf } from '../../domain/taxYear'
import { MoneyDisplay } from '../components/MoneyDisplay'
import { saveErrorMessage } from '../saveError'

export function DroveToLessonForm({ onDone }: { onDone: () => void }) {
  const { state, addEntry } = useStore()
  const [isNew, setIsNew] = useState(false)
  const [destination, setDestination] = useState('')
  const [miles, setMiles] = useState('')
  const [busy, setBusy] = useState(false)
  const [saveError, setSaveError] = useState('')
  const rates = getRates(currentTaxYear())

  const saved = useMemo(() => {
    const seen = new Map<string, number>()
    for (const e of state.entries) {
      if (e.type === 'journey' && !e.deletedAt) {
        const d = (e.details ?? {}) as { destination?: string; miles?: number }
        if (d.destination && !seen.has(d.destination)) seen.set(d.destination, d.miles ?? 0)
      }
    }
    return [...seen.entries()]
  }, [state.entries])

  // I3: miles already driven in the current tax year so the 10k split is cumulative.
  const milesAlreadyThisYear = useMemo(() => {
    return state.entries
      .filter(e => e.type === 'journey' && !e.deletedAt && taxYearOf(e.date) === currentTaxYear())
      .reduce((sum, e) => sum + (((e.details ?? {}) as { miles?: number }).miles ?? 0), 0)
  }, [state.entries])

  const milesNum = Number(miles) || 0
  const pence = mileagePence(milesNum, rates, milesAlreadyThisYear)

  async function add(dest: string, m: number) {
    if (busy) return
    setSaveError('')
    setBusy(true)
    try {
      await addEntry({
        date: new Date().toISOString().slice(0, 10),
        type: 'journey',
        amountPence: mileagePence(m, rates, milesAlreadyThisYear),
        description: `${dest}까지 운전 / Drove to ${dest}`,
        category: 'travel',
        details: { destination: dest, miles: m, ratePence: rates.mileageHigherPencePerMile },
      })
    } catch (e) {
      setSaveError(saveErrorMessage(e))
      setBusy(false)
      return
    }
    onDone()
  }

  return (
    <div>
      {saveError && <p role="alert" className="form-error">{saveError}</p>}
      {saved.map(([dest, m]) => (
        <button key={dest} className="payer-chip" disabled={busy} onClick={() => add(dest, m)}>
          {dest} — {m} miles
        </button>
      ))}
      {!isNew && (
        <button className="btn-secondary" onClick={() => setIsNew(true)}>새 장소 / Somewhere new</button>
      )}
      {isNew && (
        <div>
          <label>
            어디로 / Where to
            <input
              aria-label="destination"
              value={destination}
              onChange={e => setDestination(e.target.value)}
              placeholder="e.g. Richmond"
            />
          </label>
          <label>
            거리 / Miles
            <input
              aria-label="miles"
              value={miles}
              onChange={e => setMiles(e.target.value)}
              placeholder="e.g. 6"
            />
          </label>
          {milesNum > 0 && (
            <p>
              <span className="lang-ko">계산해 드렸어요: <MoneyDisplay pence={pence} /></span>
              <span className="lang-en">We worked this out for you: <MoneyDisplay pence={pence} /></span>
            </p>
          )}
          <button className="btn-primary" disabled={busy} onClick={() => add(destination, milesNum)}>저장 / Save</button>
        </div>
      )}
    </div>
  )
}
