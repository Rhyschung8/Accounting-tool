// src/ui/RecentlyDeleted.tsx
import { useState } from 'react'
import { useStore } from '../state/useStore'
import { MoneyDisplay } from './components/MoneyDisplay'
import { PageHelp } from './components/PageHelp'
import { PAGE_HELP } from '../config/pageHelp'
import { saveErrorMessage } from './saveError'

export function RecentlyDeleted() {
  const { state, restore } = useStore()
  const [saveError, setSaveError] = useState('')

  async function handleRestore(id: string) {
    setSaveError('')
    try { await restore(id) } catch (e) { setSaveError(saveErrorMessage(e)) }
  }

  const deleted = state.entries.filter(e => e.deletedAt)

  if (deleted.length === 0) {
    return (
      <div className="recently-deleted">
        <PageHelp content={PAGE_HELP.deleted} />
        <p>삭제된 항목 없음 / No deleted entries</p>
      </div>
    )
  }

  return (
    <div className="recently-deleted">
      <PageHelp content={PAGE_HELP.deleted} />
      {saveError && <p role="alert" className="form-error">{saveError}</p>}
      <ul>
        {deleted.map(entry => (
          <li key={entry.id} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <span>{entry.date}</span>
            <span>{entry.description}</span>
            <MoneyDisplay pence={entry.amountPence} />
            <button onClick={() => handleRestore(entry.id)}>복원 / Restore</button>
          </li>
        ))}
      </ul>
    </div>
  )
}
