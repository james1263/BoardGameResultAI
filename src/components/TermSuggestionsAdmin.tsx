import { useState } from 'react'
import { askInput } from '../lib/askConfirm'
import { getTerm } from '../data/component/termRegistry'
import {
  reviewTermSuggestion,
  SUGGEST_LIMITS,
  useAdminTermSuggestions,
  type AdminTermSuggestion,
} from '../lib/termSuggestions'
import '../styles/errata.css'

// 管理中心：VIP 提出的名詞修正（待審）。採用＝直接寫進名詞覆蓋表，全站名稱立刻更新。
export default function TermSuggestionsAdmin() {
  const { rows, error, reload } = useAdminTermSuggestions(true)
  const [message, setMessage] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  async function review(row: AdminTermSuggestion, approve: boolean) {
    if (busy) return
    setErr('')
    setMessage('')
    let reason = ''
    if (!approve) {
      const input = await askInput('退回原因（必填，提出者看得到，最多 ' + SUGGEST_LIMITS.reason + ' 字）', {
        placeholder: '例如：官方中文版譯名是另一個',
        confirmText: '退回',
      })
      if (input === null) return
      reason = input.trim().slice(0, SUGGEST_LIMITS.reason)
      if (!reason) {
        setErr('退回要寫原因。')
        return
      }
    }
    setBusy(true)
    const result = await reviewTermSuggestion(row.id, approve, reason)
    setBusy(false)
    if (result) {
      setErr(result)
      return
    }
    setMessage(approve ? '已採用，全站的名稱已更新。' : '已退回。')
    void reload()
  }

  return (
    <details
      key={rows.length > 0 ? 'has-pending' : 'no-pending'}
      className="ov-fold"
      open={rows.length > 0}
    >
      <summary>名詞修正待審（{rows.length}）</summary>
      {error && <p className="admin-error">{error}</p>}
      {err && <p className="admin-error">{err}</p>}
      {message && <p className="rb-hint">{message}</p>}
      {!error && rows.length === 0 && <p className="rb-hint">目前沒有待審的名詞修正。</p>}
      <ul className="er-list">
        {rows.map((row) => {
          const now = getTerm(row.term_id)?.name ?? row.term_id
          return (
            <li key={row.id}>
              <div className="er-title">
                《{row.bgg_name}》{now}
              </div>
              <small className="er-src">
                建議名稱：{row.name_zh || '（不改）'}
                {row.note ? `　備註：${row.note}` : ''}
              </small>
              {(row.current_name_zh || row.current_note) && (
                <small className="er-src">
                  {'　'}目前的覆蓋值：{row.current_name_zh || '（無名稱）'}
                  {row.current_note ? `　備註：${row.current_note}` : ''}
                </small>
              )}
              <div className="rb-actions">
                <button
                  type="button"
                  className="admin-link"
                  disabled={busy}
                  onClick={() => void review(row, true)}
                >
                  採用
                </button>
                <button
                  type="button"
                  className="admin-link"
                  disabled={busy}
                  onClick={() => void review(row, false)}
                >
                  退回
                </button>
              </div>
            </li>
          )
        })}
      </ul>
    </details>
  )
}
