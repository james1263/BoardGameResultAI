import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import '../styles/game-sheet-inline.css'

// 共用「選遊戲」欄位（全站只有這一種外觀）：欄位本身就是搜尋框，直接輸入，結果清單浮在欄位正下方
// （靠近畫面底部時改往上展開），選一款就填入並收起，再點欄位或點外面也會收起。
// 要「篩選眼前的清單」的搜尋不是用這個，那種用標題列的 SearchToggle（主動搜尋、不出現下拉）。
// 所有地方選完一律收起清單；要再加一款就再點一次欄位。keepOpen 保留給舊呼叫端傳入，已沒有作用。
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
  className,
  renderExtra,
  autoFocus,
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
  autoFocus?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  // 欄位下面放不下清單、上面比較寬時，清單改往上展開
  const [up, setUp] = useState(false)
  const close = useCallback(() => {
    setOpen(false)
    setQuery('')
  }, [])
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)
  // 按下去那一刻清單是不是開著：開著再點欄位＝收合，沒開＝展開
  const openBefore = useRef(false)
  // 剛選完：手機中文輸入法在欄位失焦時可能補送一次文字，這時不能把清單又打開；使用者再點欄位或按鍵才解除
  const picked = useRef(false)

  // 展開時決定往下還是往上；點欄位外面就收起清單
  useEffect(() => {
    if (!open) return
    const rect = wrapRef.current?.getBoundingClientRect()
    if (rect) {
      const below = window.innerHeight - rect.bottom
      setUp(below < 220 && rect.top > below)
    }
    function outside(event: PointerEvent) {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) close()
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open, close])

  const q = norm(query)
  const shown = useMemo(() => {
    if (!q) return games.slice(0, MAX_SHOWN)
    const hit = games.filter((g) => norm(`${g.label} ${g.search ?? ''}`).includes(q))
    const first = (g: PickGame) => norm(g.label).startsWith(q) || norm(g.search ?? '').startsWith(q)
    return [...hit.filter(first), ...hit.filter((g) => !first(g))].slice(0, MAX_SHOWN)
  }, [games, q])

  return (
    <div className={`gpi-wrap${up ? ' gpi-up' : ''}${className ? ` ${className}` : ''}`} ref={wrapRef}>
      <label className="gpi-box">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="11" cy="11" r="6.5" />
          <path d="M16 16l4.5 4.5" />
        </svg>
        <input
          ref={inputRef}
          type="text"
          value={query}
          disabled={disabled}
          autoFocus={autoFocus}
          placeholder={placeholder}
          aria-label={title}
          aria-expanded={open}
          autoComplete="off"
          onPointerDown={() => {
            picked.current = false
            openBefore.current = open
          }}
          onClick={() => {
            if (openBefore.current) {
              close()
              inputRef.current?.blur()
            } else {
              setOpen(true)
            }
          }}
          onFocus={() => {
            if (!picked.current) setOpen(true)
          }}
          onCompositionStart={() => {
            picked.current = false
          }}
          onChange={(event) => {
            if (picked.current) return
            setQuery(event.target.value)
            setOpen(true)
          }}
          onKeyDown={(event) => {
            // 229／Process 是輸入法組字中的按鍵，不算使用者重新開始輸入
            if (event.key !== 'Process' && event.keyCode !== 229) picked.current = false
            if (event.key === 'Escape') {
              close()
              inputRef.current?.blur()
            }
          }}
        />
        {query !== '' && !disabled && (
          <button
            type="button"
            className="ui-stog-x"
            aria-label="清除文字"
            onClick={(event) => {
              event.preventDefault()
              setQuery('')
              setOpen(true)
              inputRef.current?.focus()
            }}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        )}
      </label>
      {open &&
        (shown.length === 0 ? (
          <p className="gpi-empty">找不到符合的遊戲。</p>
        ) : (
          <ul className="gpi-list">
            {shown.map((g) => (
              <li key={g.key} className="gpi-item">
                <button
                  type="button"
                  className="gpi-main"
                  onClick={() => {
                    picked.current = true
                    onPick(g.key)
                    inputRef.current?.blur()
                    close()
                  }}
                >
                  {g.label}
                </button>
                {renderExtra?.(g.key)}
              </li>
            ))}
          </ul>
        ))}
    </div>
  )
}
