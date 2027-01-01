// src/ui/components/ReceiptPicker.tsx
import { useState } from 'react'
import { IconReceipt } from './icons'

const MAX_BYTES = 20 * 1024 * 1024

/**
 * Pick a receipt photo or PDF. No `capture` attribute, so on a phone she can
 * choose between taking a photo and picking one she already took.
 */
export function ReceiptPicker({
  file,
  onChange,
  hasExisting = false,
}: {
  file: File | null
  onChange: (file: File | null) => void
  hasExisting?: boolean
}) {
  const [error, setError] = useState('')

  function handle(f: File | undefined) {
    setError('')
    if (!f) { onChange(null); return }
    const okType = f.type.startsWith('image/') || f.type === 'application/pdf' || f.type === ''
    if (!okType) {
      setError('사진이나 PDF만 올릴 수 있어요. / Please choose a photo or a PDF.')
      onChange(null)
      return
    }
    if (f.size > MAX_BYTES) {
      setError('파일이 너무 커요 (최대 20MB). / That file is too big (20MB max).')
      onChange(null)
      return
    }
    onChange(f)
  }

  return (
    <div className="receipt-picker">
      <label>
        {hasExisting ? '영수증 바꾸기 / Replace receipt' : '영수증 사진 (선택) / Receipt photo (optional)'}
        <input
          aria-label="receipt"
          type="file"
          accept="image/*,application/pdf"
          onChange={e => handle(e.target.files?.[0])}
        />
      </label>
      {file && <p className="receipt-picker__chosen"><IconReceipt size={16} /> {file.name}</p>}
      {error && <p role="alert" className="form-error">{error}</p>}
    </div>
  )
}

export const RECEIPT_UPLOAD_ERROR =
  '영수증을 올리지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요. / The receipt didn\'t upload. Please check your internet connection and try again.'
