// src/ui/forms/DroveToLessonForm.tsx
import { useMemo, useState } from 'react'
import { useStore } from '../../state/useStore'
import { isValidMiles, mileagePence, milesBefore } from '../../domain/mileage'
import { getRates } from '../../config/taxYears'
import { localIsoDate, taxYearOf } from '../../domain/taxYear'
import { MoneyDisplay } from '../components/MoneyDisplay'
import { saveErrorMessage } from '../saveError'

export function DroveToLessonForm({ onDone }: { onDone: () => void }) {
  const { state, addEntry } = useStore()
  const [isNew, setIsNew] = useState(false)
  const [destination, setDestination] = useState('')
  const [miles, setMiles] = useState('')
  const [date, setDate] = useState(localIsoDate())
  const [inputError, setInputError] = useState('')
  const [busy, setBusy] = useState(false)
  const [saveError, setSaveError] = useState('')
  // Rates and the 10,000-mile split follow the journey's own tax year, not today's.
  const dateValid = /^\d{4}-\d{2}-\d{2}$/.test(date)
  const journeyYear = taxYearOf(dateValid ? date : localIsoDate())
  const rates = getRates(journeyYear)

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

  // I3: miles already driven earlier in the journey's tax year, so the 10k split is
  // cumulative — counted the same way as when a journey is edited.
  const effectiveDate = dateValid ? date : localIsoDate()
  const milesAlreadyThisYear = useMemo(
    () => milesBefore(state.entries, effectiveDate, '', new Date().toISOString()),
    [state.entries, effectiveDate],
  )

  const milesNum = Number(miles.trim())
  const milesValid = isValidMiles(miles.trim() === '' ? NaN : milesNum)
  const pence = milesValid ? mileagePence(milesNum, rates, milesAlreadyThisYear) : 0

  async function add(dest: string, m: number) {
    if (busy) return
    setSaveError('')
    if (!dateValid) {
      setInputError('날짜를 선택해 주세요. / Please choose a date.')
      return
    }
    if (!dest.trim()) {
      setInputError('어디로 갔는지 입력해 주세요. / Please enter where you drove to.')
      return
    }
    if (!isValidMiles(m)) {
      setInputError('거리(마일)를 숫자로 입력해 주세요 (예: 6). / Please enter the miles as a number (e.g. 6).')
      return
    }
    setInputError('')
    setBusy(true)
    try {
      await addEntry({
        date,
        type: 'journey',
        amountPence: mileagePence(m, rates, milesAlreadyThisYear),
        description: `${dest.trim()}까지 운전 / Drove to ${dest.trim()}`,
        category: 'travel',
        details: { destination: dest.trim(), miles: m, ratePence: rates.mileageHigherPencePerMile },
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
      {inputError && <p role="alert" className="form-error">{inputError}</p>}
      <label>
        날짜 / Date
        <input
          aria-label="date"
          type="date"
          value={date}
          onChange={e => { setDate(e.target.value); setInputError('') }}
        />
      </label>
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
              onChange={e => { setDestination(e.target.value); setInputError('') }}
              placeholder="e.g. Richmond"
            />
          </label>
          <label>
            거리(마일) / Miles
            <input
              aria-label="miles"
              value={miles}
              inputMode="decimal"
              onChange={e => { setMiles(e.target.value); setInputError('') }}
              placeholder="e.g. 6"
            />
          </label>
          {milesValid && (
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
