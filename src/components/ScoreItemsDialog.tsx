import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useBackClose } from '../lib/useBackClose'
import type { ScoreItem } from '../lib/useMyGatheringScores'
import '../styles/score-items.css'

// 完整各項分數視窗（規則 143、144）：「我的分數」、聚會視窗歷史聚會共用。
// ✕、Esc、手機返回都只回來源畫面。舊分數沒有各項 → 顯示說明文字。
export function ScoreItemsDialog({
  title,
  total,
  items,
  onClose,
}: {
  title: string
  total: number
  items: ScoreItem[] | null
  onClose: () => void
}) {
  useBackClose(onClose, true)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return createPortal(
    <div
      className="sid-backdrop"
      onClick={(e) => {
        e.stopPropagation()
        onClose()
      }}
    >
      <div className="sid-box" role="dialog" aria-label="各項分數" onClick={(e) => e.stopPropagation()}>
        <div className="sid-head">
          <b className="sid-title">{title}</b>
          <button type="button" className="sid-x" aria-label="關閉" onClick={onClose}>
            ✕
          </button>
        </div>
        {items === null ? (
          <p className="sid-note">這一局沒有各項分數。</p>
        ) : (
          <ul className="sid-list">
            {items.map((it, k) => (
              <li key={k}>
                <span className="sid-icon">{it.i || '•'}</span>
                <span className="sid-name">
                  {it.n}
                  {it.a && <small className="sid-admin">管理員</small>}
                </span>
                <span className={`sid-val${it.g < 0 ? ' neg' : ''}`}>
                  {it.g < 0 ? '−' : '+'}
                  {it.v}
                </span>
              </li>
            ))}
          </ul>
        )}
        <div className="sid-total">
          <span>總分</span>
          <b>{total}</b>
        </div>
      </div>
    </div>,
    document.body,
  )
}

// 可點的分數文字：點了開各項分數視窗；放在別的按鈕裡面也不會連帶觸發外層（事件擋在這裡）
export function ScoreChip({
  title,
  total,
  items,
  children,
  className,
}: {
  title: string
  total: number
  items: ScoreItem[] | null
  children: React.ReactNode
  className?: string
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <small
        role="button"
        tabIndex={0}
        className={`${className ?? ''} sid-chip`}
        onClick={(e) => {
          e.stopPropagation()
          setOpen(true)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.stopPropagation()
            e.preventDefault()
            setOpen(true)
          }
        }}
      >
        {children}
      </small>
      {open && <ScoreItemsDialog title={title} total={total} items={items} onClose={() => setOpen(false)} />}
    </>
  )
}
