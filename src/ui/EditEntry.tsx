// src/ui/EditEntry.tsx
import { useState } from 'react'
import { useStore } from '../state/useStore'
import { parsePence } from '../domain/money'
import { CATEGORIES } from '../config/categories'
import type { Entry } from '../domain/entry'
import { saveErrorMessage } from './saveError'

export function EditEntry({ entry, onClose }: { entry: Entry; onClose: () => void }) {
  const { updateEntry, softDelete, restore } = useStore()
  const [date, setDate] = useState(entry.date)
  const [amount, setAmount] = useState((entry.amountPence / 100).toFixed(2))
  const [description, setDescription] = useState(entry.description)
  const [category, setCategory] = useState(entry.category)
  const [deleted, setDeleted] = useState(false)
  const [saveError, setSaveError] = useState('')

  async function attempt(fn: () => Promise<void>): Promise<boolean> {
    setSaveError('')
    try { await fn(); return true } catch (e) { setSaveError(saveErrorMessage(e)); return false }
  }

  async function handleSave() {
    const pence = parsePence(amount)
    if (pence === null) return
    if (await attempt(() => updateEntry(entry.id, { date, amountPence: pence, description, category }))) onClose()
  }

  async function handleDelete() {
    if (await attempt(() => softDelete(entry.id))) setDeleted(true)
  }

  async function handleUndo() {
    if (await attempt(() => restore(entry.id))) setDeleted(false)
  }

  return (
    <div className="edit-entry">
      {saveError && <p role="alert" className="form-error">{saveError}</p>}
      <label>
        날짜 / Date
        <input
          aria-label="date"
          type="date"
          value={date}
          onChange={e => setDate(e.target.value)}
        />
      </label>
      <label>
        금액 / Amount
        <input
          aria-label="amount"
          value={amount}
          onChange={e => setAmount(e.target.value)}
        />
      </label>
      <label>
        설명 / Description
        <input
          aria-label="description"
          value={description}
          onChange={e => setDescription(e.target.value)}
        />
      </label>
      {entry.type === 'income' ? (
        <p className="entry-category-fixed">
          분류 / Category: 수입 / Income
        </p>
      ) : (
        <label>
          분류 / Category
          <select
            aria-label="category"
            value={category}
            onChange={e => setCategory(e.target.value)}
          >
            {CATEGORIES.map(cat => (
              <option key={cat.key} value={cat.key}>
                {cat.labelKo} / {cat.labelEn}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="edit-entry-actions">
        <button onClick={handleSave}>저장 / Save</button>
        {!deleted && (
          <button onClick={handleDelete}>삭제 / Delete</button>
        )}
        {deleted && (
          <button onClick={handleUndo}>되돌리기 / Undo</button>
        )}
        <button onClick={onClose}>닫기 / Close</button>
      </div>
    </div>
  )
}
