// src/ui/forms/WorkedFromHomeForm.tsx
import { useState } from 'react'
import { useStore } from '../../state/useStore'
import { currentTaxYear } from '../../domain/taxYear'
import { getRates } from '../../config/taxYears'
import { hoursPerMonthFromWeekly, monthlyBandPence } from '../../domain/homeOffice'
import { MoneyDisplay } from '../components/MoneyDisplay'
import { saveErrorMessage } from '../saveError'

export function WorkedFromHomeForm({ onDone }: { onDone: () => void }) {
  const { state, setHomeHours } = useStore()
  const [hours, setHours] = useState(String(state.settings.hoursPerWeekAtHome))
  const [busy, setBusy] = useState(false)
  const [saveError, setSaveError] = useState('')

  const h = Number(hours)
  const valid = hours.trim() !== '' && Number.isFinite(h) && h >= 0
  const monthlyHours = valid ? hoursPerMonthFromWeekly(h) : 0
  const monthlyPence = valid ? monthlyBandPence(h, getRates(currentTaxYear())) : 0

  async function handleSave() {
    if (busy || !valid) return
    setSaveError('')
    setBusy(true)
    try {
      await setHomeHours(h, [currentTaxYear()])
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
      <label>
        주당 재택근무 시간 / Hours per week working from home
        <input
          aria-label="hours per week"
          type="number"
          min={0}
          value={hours}
          onChange={e => setHours(e.target.value)}
        />
      </label>
      {valid && h > 0 && (
        <p>
          <span className="lang-ko">한 달에 약 {monthlyHours}시간 → 매달 <MoneyDisplay pence={monthlyPence} /></span>
          <span className="lang-en">About {monthlyHours} hours a month → <MoneyDisplay pence={monthlyPence} /> a month</span>
        </p>
      )}
      <button className="btn-primary" disabled={busy || !valid} onClick={handleSave}>저장 / Save</button>
    </div>
  )
}
