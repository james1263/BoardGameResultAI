import { useEffect, useLayoutEffect, useRef, useState } from 'react'

// 搜尋：平常只有一個放大鏡圖示。點了以後放大鏡留在原位，輸入框在同一列往左延伸（蓋住標題與放大鏡左邊的圖示，
// 不蓋放大鏡本身與它右邊的圖示，例如 ✕）；再點放大鏡＝清空並收起。框內右邊的 ✕（有字才出現）只清空文字、不收起。
// 用法：放在一個加了 class="ui-stog-host" 的橫列裡（那一列要有 position: relative，ui-kit.css 已設）；
// 放大鏡要放在這一列「最右邊那一群」的最左邊（右邊只能再有 ✕ 之類）。
export default function SearchToggle({
  value,
  onChange,
  placeholder,
  label = '搜尋',
  disabled = false,
}: {
  value: string
  onChange: (value: string) => void
  placeholder: string
  label?: string
  // true＝放大鏡變灰、不能按（例如這個分頁沒有可搜尋的內容）；已展開的框會一併收起
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  // 輸入框右邊要留給「放大鏡與它右邊的圖示」的寬度
  const [reserve, setReserve] = useState(0)
  const btnRef = useRef<HTMLButtonElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const searching = !disabled && (open || value !== '')

  useEffect(() => {
    if (disabled) setOpen(false)
  }, [disabled])

  useEffect(() => {
    if (open && !disabled) inputRef.current?.focus()
  }, [open, disabled])

  useLayoutEffect(() => {
    if (!searching) return
    function measure() {
      const btn = btnRef.current
      const host = btn?.closest('.ui-stog-host')
      if (!btn || !host) return
      setReserve(Math.max(0, Math.round(host.getBoundingClientRect().right - btn.getBoundingClientRect().left)))
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [searching])

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className={`ui-iconbtn ui-stog-btn${searching ? ' is-on' : ''}`}
        aria-label={label}
        aria-expanded={searching}
        disabled={disabled}
        onClick={() => {
          if (searching) {
            onChange('')
            setOpen(false)
          } else {
            setOpen(true)
          }
        }}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="11" cy="11" r="6.5" />
          <path d="M16 16l4.5 4.5" />
        </svg>
      </button>
      {searching && (
        <div className="ui-stog-box" style={{ right: reserve }}>
          <input
            ref={inputRef}
            type="search"
            className="ui-stog-input"
            placeholder={placeholder}
            aria-label={placeholder}
            value={value}
            onChange={(event) => onChange(event.target.value)}
          />
          {value !== '' && (
            <button
              type="button"
              className="ui-stog-x"
              aria-label="清除文字"
              onClick={() => {
                onChange('')
                inputRef.current?.focus()
              }}
            >
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          )}
        </div>
      )}
    </>
  )
}
