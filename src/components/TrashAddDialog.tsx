import { useState } from 'react'
import { createPortal } from 'react-dom'
import type { TrashAddInput } from '../lib/useTrashActions'

function today(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// 管理者直接把以前賣掉、送人的遊戲記進垃圾桶（不必先上傳再刪除）；沒有封面，之後可以還原再補
export default function TrashAddDialog({
  onSubmit,
  onClose,
}: {
  onSubmit: (input: TrashAddInput) => Promise<string | null>
  onClose: () => void
}) {
  const [name, setName] = useState('')
  const [bggName, setBggName] = useState('')
  const [reason, setReason] = useState('')
  const [date, setDate] = useState(today)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit() {
    if (busy) return
    setBusy(true)
    setError('')
    const result = await onSubmit({ name, bggName, reason, date })
    setBusy(false)
    if (result === null) onClose()
    else setError(result)
  }

  return createPortal(
    <div className="tad-backdrop" onClick={onClose}>
      <form
        className="tad-card"
        role="dialog"
        aria-modal="true"
        aria-label="直接新增到垃圾桶"
        onClick={(event) => event.stopPropagation()}
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        <h3 className="tad-title">直接新增到垃圾桶</h3>
        <label className="tad-field">
          <span>遊戲名稱（必填）</span>
          <input value={name} maxLength={100} autoFocus placeholder="例如：情書" onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="tad-field">
          <span>bggName（必填，不能和現有的重複）</span>
          <input value={bggName} maxLength={150} placeholder="例如：Love Letter" onChange={(e) => setBggName(e.target.value)} />
        </label>
        <label className="tad-field">
          <span>移除原因（選填）</span>
          <input value={reason} maxLength={200} placeholder="例如：已售出、送人" onChange={(e) => setReason(e.target.value)} />
        </label>
        <label className="tad-field">
          <span>移除日期</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        {error && <p className="tad-error" role="alert">{error}</p>}
        <div className="tad-foot">
          <button type="button" className="tad-cancel" onClick={onClose} disabled={busy}>
            取消
          </button>
          <button type="submit" className="tad-ok" disabled={busy || !name.trim() || !bggName.trim()}>
            {busy ? '新增中…' : '新增'}
          </button>
        </div>
      </form>
    </div>,
    document.body,
  )
}
