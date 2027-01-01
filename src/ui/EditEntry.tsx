// src/ui/EditEntry.tsx
import { useEffect, useRef, useState } from 'react'
import { useStore } from '../state/useStore'
import { parsePence } from '../domain/money'
import { CATEGORIES } from '../config/categories'
import type { Entry } from '../domain/entry'
import { getRates } from '../config/taxYears'
import { taxYearOf } from '../domain/taxYear'
import { isValidMiles, journeyMiles, mileagePence, milesBefore } from '../domain/mileage'
import { saveErrorMessage } from './saveError'
import { ReceiptPicker, RECEIPT_UPLOAD_ERROR } from './components/ReceiptPicker'

export function EditEntry({ entry, onClose }: { entry: Entry; onClose: () => void }) {
  const { state, updateEntry, softDelete, restore, uploadReceipt, receiptUrl } = useStore()
  // Older journeys saved without miles are edited by amount, like any other entry.
  const isJourney = entry.type === 'journey' && journeyMiles(entry) > 0
  const isExpense = entry.type === 'expense'
  const [receipt, setReceipt] = useState<File | null>(null)
  const uploaded = useRef<{ file: File; name: string } | null>(null)
  const [viewUrl, setViewUrl] = useState<string | null>(null)

  // Fetch a short-lived link up front so "View receipt" is a plain link
  // (opening a window after an await gets blocked on iPhone).
  useEffect(() => {
    let live = true
    if (entry.receiptFile) {
      receiptUrl(entry.receiptFile).then(u => { if (live) setViewUrl(u) }).catch(() => {})
    }
    return () => { live = false }
  }, [entry.receiptFile, receiptUrl])
  const [date, setDate] = useState(entry.date)
  const [amount, setAmount] = useState((entry.amountPence / 100).toFixed(2))
  const [miles, setMiles] = useState(String(journeyMiles(entry)))
  const [description, setDescription] = useState(entry.description)
  const [category, setCategory] = useState(entry.category)
  const [deleted, setDeleted] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [inputError, setInputError] = useState('')

  async function attempt(fn: () => Promise<void>): Promise<boolean> {
    setSaveError('')
    try { await fn(); return true } catch (e) { setSaveError(saveErrorMessage(e)); return false }
  }

  async function handleSave() {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setInputError('날짜를 선택해 주세요. / Please choose a date.')
      return
    }
    let patch: Partial<Entry>
    if (isJourney) {
      // A journey's amount comes from its miles, so editing the miles (or the
      // date, which can change the rate) works the amount out again.
      const m = Number(miles.trim())
      if (miles.trim() === '' || !isValidMiles(m)) {
        setInputError('거리(마일)를 숫자로 입력해 주세요 (예: 6). / Please enter the miles as a number (e.g. 6).')
        return
      }
      const rates = getRates(taxYearOf(date))
      const already = milesBefore(state.entries, date, entry.id, entry.createdAt)
      patch = {
        date,
        amountPence: mileagePence(m, rates, already),
        description,
        category,
        details: { ...(entry.details ?? {}), miles: m, ratePence: rates.mileageHigherPencePerMile },
      }
    } else {
      const pence = parsePence(amount)
      if (pence === null) {
        setInputError('올바른 금액을 입력해 주세요. / Please enter a valid amount.')
        return
      }
      patch = { date, amountPence: pence, description, category }
    }
    setInputError('')
    if (receipt) {
      try {
        if (uploaded.current?.file !== receipt) {
          uploaded.current = { file: receipt, name: await uploadReceipt(receipt) }
        }
        patch.receiptFile = uploaded.current.name
      } catch {
        setSaveError(RECEIPT_UPLOAD_ERROR)
        return
      }
    }
    if (await attempt(() => updateEntry(entry.id, patch))) onClose()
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
      {isJourney ? (
        <label>
          거리(마일) / Miles
          <input
            aria-label="miles"
            inputMode="decimal"
            value={miles}
            onChange={e => { setMiles(e.target.value); setInputError('') }}
          />
        </label>
      ) : (
        <label>
          금액 / Amount
          <input
            aria-label="amount"
            value={amount}
            onChange={e => { setAmount(e.target.value); setInputError('') }}
          />
        </label>
      )}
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
      {isExpense && entry.receiptFile && (
        viewUrl
          ? <p><a href={viewUrl} target="_blank" rel="noreferrer">영수증 보기 / View receipt</a></p>
          : <p className="receipt-picker__chosen">영수증 첨부됨 / Receipt attached</p>
      )}
      {isExpense && (
        <ReceiptPicker file={receipt} onChange={setReceipt} hasExisting={!!entry.receiptFile} />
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
