import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useBackClose } from '../lib/useBackClose'
import '../styles/sort-sheet.css'
import '../styles/game-sheet-picker.css'

// 共用「選遊戲」欄位：平常是一個欄位（顯示提示文字），點了從底部跳出面板，
// 面板裡有搜尋框與遊戲清單，點一款就選取。全站選遊戲都用它，不要每頁自己寫一套輸入框＋候選清單。
// keepOpen＝選完不關面板（用在一次加入多款，例如預計聚會的指定遊戲；已選的請由呼叫端從 games 拿掉）。
export type PickGame = {
  key: string // 回傳給 onPick 的值（通常是 bggName）
  label: string // 清單上顯示的名稱
  search?: string // 額外可被搜尋的文字（例如英文 bggName）
}

const MAX_SHOWN = 100

function norm(text: string): string {
  return text.toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '')
}

export default function GameSheetPicker({
  games,
  onPick,
  placeholder = '選擇遊戲',
  title = '選擇遊戲',
  disabled,
  keepOpen,
  className,
  renderExtra,
}: {
  games: PickGame[]
  onPick: (key: string) => void
  placeholder?: string
  title?: string
  disabled?: boolean
  keepOpen?: boolean
  className?: string
  // 每一列右側可多放東西（例如想玩人數）
  renderExtra?: (key: string) => ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const close = useCallback(() => {
    setOpen(false)
    setQuery('')
  }, [])
  useBackClose(close, open)

  const q = norm(query)
  const shown = useMemo(() => {
    if (!q) return games.slice(0, MAX_SHOWN)
    const hit = games.filter((g) => norm(`${g.label} ${g.search ?? ''}`).includes(q))
    const first = (g: PickGame) => norm(g.label).startsWith(q) || norm(g.search ?? '').startsWith(q)
    return [...hit.filter(first), ...hit.filter((g) => !first(g))].slice(0, MAX_SHOWN)
  }, [games, q])

  return (
    <>
      <button
        type="button"
        className={`gp-field${className ? ` ${className}` : ''}`}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <span className="gp-ph">{placeholder}</span>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="11" cy="11" r="6.5" />
          <path d="M16 16l4.5 4.5" />
        </svg>
      </button>
      {open &&
        createPortal(
          <div className="ui-sheet-backdrop" onClick={close}>
            <div
              className="ui-sheet"
              role="dialog"
              aria-modal="true"
              aria-label={title}
              onClick={(event) => event.stopPropagation()}
            >
              <div className="ui-sheet-head">
                <h3>{title}</h3>
                <button type="button" className="ui-sheet-x" aria-label="關閉" onClick={close}>
                  ×
                </button>
              </div>
              <input
                type="search"
                className="ui-search gp-search"
                placeholder="輸入遊戲名稱（中文或英文）"
                aria-label="搜尋遊戲"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              {shown.length === 0 ? (
                <p className="gp-empty">找不到符合的遊戲。</p>
              ) : (
                <ul className="gp-list">
                  {shown.map((g) => (
                    <li key={g.key} className="gp-item">
                      <button
                        type="button"
                        className="gp-main"
                        onClick={() => {
                          onPick(g.key)
                          if (!keepOpen) close()
                        }}
                      >
                        {g.label}
                      </button>
                      {renderExtra?.(g.key)}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
