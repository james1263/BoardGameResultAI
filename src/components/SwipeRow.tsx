import { useRef, useState, type ReactNode } from 'react'
import '../styles/swipe-row.css'

// 全站「刪除」統一元件（使用者決定 2026-12-03）
// 手機：整列往右滑，左邊露出紅色「刪除」，再點一下才刪；滑不夠遠會彈回。
// 電腦（滑鼠）：滑動不啟用，改放 <DeleteButton />（垃圾桶圖示，按兩次確定）；手機看不到這顆鈕。

const OPEN_W = 88

const SV = {
  viewBox: '0 0 24 24',
  width: 18,
  height: 18,
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
}

const TRASH = 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3'

export function SwipeRow({
  children,
  onDelete,
  disabled = false,
}: {
  children: ReactNode
  onDelete: () => void
  // true＝這列不能刪（例如只剩一組），不啟用滑動
  disabled?: boolean
}) {
  const [dx, setDx] = useState(0)
  const [open, setOpen] = useState(false)
  const [drag, setDrag] = useState(false)
  const st = useRef<{ x: number; y: number; base: number; lock: boolean } | null>(null)
  const cur = useRef(0)
  const moved = useRef(false)

  function move(next: number) {
    cur.current = next
    setDx(next)
  }

  function finish() {
    const s = st.current
    st.current = null
    if (!s || !s.lock) return
    const nowOpen = cur.current >= OPEN_W * 0.6
    setOpen(nowOpen)
    setDrag(false)
    move(nowOpen ? OPEN_W : 0)
    window.setTimeout(() => {
      moved.current = false
    }, 0)
  }

  if (disabled) return <div className="sw">{children}</div>

  return (
    <div className="sw">
      {dx > 0 && (
        <button
          type="button"
          className="sw-del"
          style={{ width: dx }}
          tabIndex={open ? 0 : -1}
          aria-hidden={!open}
          aria-label="刪除"
          onClick={onDelete}
        >
          <svg {...SV}>
            <path d={TRASH} />
          </svg>
          <span>刪除</span>
        </button>
      )}
      <div
        className={`sw-body${drag ? ' dragging' : ''}`}
        style={{ marginLeft: dx }}
        onPointerDown={(event) => {
          if (event.pointerType === 'mouse') return
          st.current = { x: event.clientX, y: event.clientY, base: open ? OPEN_W : 0, lock: false }
        }}
        onPointerMove={(event) => {
          const s = st.current
          if (!s) return
          const ddx = event.clientX - s.x
          const ddy = event.clientY - s.y
          if (!s.lock) {
            if (Math.abs(ddy) > 10 && Math.abs(ddy) > Math.abs(ddx)) {
              st.current = null
              return
            }
            if (Math.abs(ddx) <= 8 || Math.abs(ddx) < Math.abs(ddy)) return
            s.lock = true
            moved.current = true
            setDrag(true)
            event.currentTarget.setPointerCapture(event.pointerId)
          }
          move(Math.max(0, Math.min(OPEN_W + 24, s.base + ddx)))
        }}
        onPointerUp={finish}
        onPointerCancel={finish}
        onClickCapture={(event) => {
          if (moved.current) {
            event.preventDefault()
            event.stopPropagation()
            return
          }
          if (open) {
            event.preventDefault()
            event.stopPropagation()
            setOpen(false)
            move(0)
          }
        }}
      >
        {children}
      </div>
    </div>
  )
}

// 電腦版刪除鈕：第一下變成打勾（3 秒內再按一次才刪）；手機（觸控）自動隱藏
export function DeleteButton({
  onDelete,
  className = '',
  disabled = false,
}: {
  onDelete: () => void
  className?: string
  disabled?: boolean
}) {
  const [armed, setArmed] = useState(false)
  const timer = useRef<number | null>(null)

  function press() {
    if (armed) {
      setArmed(false)
      if (timer.current !== null) window.clearTimeout(timer.current)
      onDelete()
      return
    }
    setArmed(true)
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setArmed(false), 3000)
  }

  return (
    <button
      type="button"
      className={`${className} sw-desk-only${armed ? ' armed' : ''}`}
      aria-label={armed ? '再按一次確定刪除' : '刪除'}
      disabled={disabled}
      onClick={press}
    >
      {armed ? (
        <svg {...SV}>
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      ) : (
        <svg {...SV}>
          <path d={TRASH} />
        </svg>
      )}
    </button>
  )
}

export default SwipeRow
