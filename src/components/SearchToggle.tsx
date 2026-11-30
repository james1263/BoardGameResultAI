import { useEffect, useRef, useState } from 'react'

// 搜尋：平常只有一個放大鏡圖示，點了才展開輸入框（跟首頁工具列一樣）。
// 用法：放在一個加了 class="ui-stog-host" 的橫列裡（那一列要有 position: relative，ui-kit.css 已設）。
// 有輸入文字時維持展開；按 × 清空並收起。
export default function SearchToggle({
  value,
  onChange,
  placeholder,
  label = '搜尋',
}: {
  value: string
  onChange: (value: string) => void
  placeholder: string
  label?: string
}) {
  const [open, setOpen] = useState(false)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const searching = open || value !== ''

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  return (
    <>
      <button
        type="button"
        className={`ui-iconbtn ui-stog-btn${searching ? ' is-on' : ''}`}
        aria-label={label}
        aria-expanded={searching}
        onClick={() => setOpen((v) => !v)}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="11" cy="11" r="6.5" />
          <path d="M16 16l4.5 4.5" />
        </svg>
      </button>
      {searching && (
        <div className="ui-stog-box">
          <input
            ref={inputRef}
            type="search"
            className="ui-search"
            placeholder={placeholder}
            aria-label={placeholder}
            value={value}
            onChange={(event) => onChange(event.target.value)}
          />
          <button
            type="button"
            className="ui-stog-x"
            aria-label="清除並收起搜尋"
            onClick={() => {
              onChange('')
              setOpen(false)
            }}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
      )}
    </>
  )
}
